const { getPool, query } = require("./db");
const memory = require("./memory-store");

function parseDate(value) {
  return new Date(`${value}T12:00:00`);
}

function datesOverlap(aStart, aEnd, bStart, bEnd) {
  return parseDate(aStart) < parseDate(bEnd) && parseDate(aEnd) > parseDate(bStart);
}

function getNights(checkin, checkout) {
  const millisecondsPerDay = 1000 * 60 * 60 * 24;
  return Math.round((parseDate(checkout) - parseDate(checkin)) / millisecondsPerDay);
}

function isDatabaseEnabled() {
  return Boolean(getPool());
}

async function listCategories() {
  if (!isDatabaseEnabled()) {
    return memory.categories;
  }

  return query(`
    select
      id,
      name,
      capacity,
      daily_rate as "dailyRate",
      description
    from room_categories
    where active = true
    order by daily_rate asc
  `);
}

async function getAvailability({ checkin, checkout, guests }) {
  if (!isDatabaseEnabled()) {
    return memory.categories.map((category) => {
      const booked = memory.reservations.filter(
        (reservation) =>
          reservation.categoryId === category.id &&
          ["pending_payment", "confirmed"].includes(reservation.status) &&
          datesOverlap(checkin, checkout, reservation.checkin, reservation.checkout)
      ).length;
      const available = category.inventory - booked;
      const nights = getNights(checkin, checkout);

      return {
        ...category,
        available,
        total: category.dailyRate * nights,
        canBook: available > 0 && guests <= category.capacity
      };
    });
  }

  return query(
    `
      with rooms_by_category as (
        select category_id, count(*)::int as total_rooms
        from rooms
        where active = true
        group by category_id
      ),
      blocked as (
        select r.category_id, count(*)::int as blocked_rooms
        from reservations res
        join rooms r on r.id = res.room_id
        where res.status in ('pending_payment', 'confirmed')
          and res.checkin_date < $2::date
          and res.checkout_date > $1::date
        group by r.category_id
      )
      select
        c.id,
        c.name,
        c.capacity,
        c.daily_rate as "dailyRate",
        c.description,
        greatest(coalesce(rc.total_rooms, 0) - coalesce(b.blocked_rooms, 0), 0)::int as available,
        (c.daily_rate * $4::int)::numeric(10, 2) as total,
        (
          greatest(coalesce(rc.total_rooms, 0) - coalesce(b.blocked_rooms, 0), 0) > 0
          and c.capacity >= $3::int
        ) as "canBook"
      from room_categories c
      left join rooms_by_category rc on rc.category_id = c.id
      left join blocked b on b.category_id = c.id
      where c.active = true
      order by c.daily_rate asc
    `,
    [checkin, checkout, guests, getNights(checkin, checkout)]
  );
}

async function createReservation(payload) {
  const nights = getNights(payload.checkin, payload.checkout);
  const availability = await getAvailability({
    checkin: payload.checkin,
    checkout: payload.checkout,
    guests: payload.guests
  });
  const category = availability.find((item) => item.id === payload.categoryId);

  if (!category || !category.canBook) {
    const error = new Error("Categoria indisponivel para o periodo selecionado");
    error.statusCode = 409;
    throw error;
  }

  if (!isDatabaseEnabled()) {
    const guest = {
      id: `G-${Date.now()}`,
      name: payload.guest.name,
      phone: payload.guest.phone,
      document: payload.guest.document
    };
    const reservation = {
      id: `R-${Date.now()}`,
      categoryId: payload.categoryId,
      checkin: payload.checkin,
      checkout: payload.checkout,
      guests: payload.guests,
      guestId: guest.id,
      notes: payload.notes || "",
      status: "pending_payment",
      total: category.total
    };

    memory.guests.push(guest);
    memory.reservations.push(reservation);
    return { reservation, category, nights };
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("begin");

    const roomResult = await client.query(
      `
        select r.id
        from rooms r
        where r.category_id = $1
          and r.active = true
          and not exists (
            select 1
            from reservations res
            where res.room_id = r.id
              and res.status in ('pending_payment', 'confirmed')
              and res.checkin_date < $3::date
              and res.checkout_date > $2::date
          )
        order by r.name
        limit 1
        for update skip locked
      `,
      [payload.categoryId, payload.checkin, payload.checkout]
    );

    if (roomResult.rowCount === 0) {
      const error = new Error("Nenhum quarto disponivel para travar a reserva");
      error.statusCode = 409;
      throw error;
    }

    const guestResult = await client.query(
      `
        insert into guests (name, phone, document)
        values ($1, $2, $3)
        returning id, name, phone, document
      `,
      [payload.guest.name, payload.guest.phone, payload.guest.document]
    );

    const reservationResult = await client.query(
      `
        insert into reservations (
          guest_id,
          room_id,
          checkin_date,
          checkout_date,
          guests_count,
          notes,
          status,
          total_amount
        )
        values ($1, $2, $3, $4, $5, $6, 'pending_payment', $7)
        returning
          id,
          checkin_date as checkin,
          checkout_date as checkout,
          guests_count as guests,
          notes,
          status,
          total_amount as total
      `,
      [
        guestResult.rows[0].id,
        roomResult.rows[0].id,
        payload.checkin,
        payload.checkout,
        payload.guests,
        payload.notes || "",
        category.total
      ]
    );

    await client.query("commit");
    return {
      reservation: reservationResult.rows[0],
      guest: guestResult.rows[0],
      category,
      nights
    };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function savePayment(payment) {
  if (!isDatabaseEnabled()) {
    memory.payments.push(payment);
    return payment;
  }

  const rows = await query(
    `
      insert into payments (
        reservation_id,
        provider,
        provider_payment_id,
        status,
        amount,
        pix_qr_code,
        payment_url
      )
      values ($1, $2, $3, $4, $5, $6, $7)
      returning *
    `,
    [
      payment.reservationId,
      payment.provider,
      payment.providerPaymentId,
      payment.status,
      payment.amount,
      payment.pixQrCode,
      payment.paymentUrl
    ]
  );

  return rows[0];
}

async function confirmReservationByPayment(providerPaymentId, providerStatus) {
  const approved = ["approved", "confirmed", "received"].includes(providerStatus);

  if (!approved) {
    return { confirmed: false };
  }

  if (!isDatabaseEnabled()) {
    const payment = memory.payments.find((item) => item.providerPaymentId === providerPaymentId);
    if (!payment) {
      return { confirmed: false };
    }

    payment.status = "approved";
    const reservation = memory.reservations.find((item) => item.id === payment.reservationId);
    if (reservation) {
      reservation.status = "confirmed";
    }

    return { confirmed: Boolean(reservation), reservation };
  }

  const rows = await query(
    `
      update payments p
      set status = 'approved', updated_at = now()
      from reservations r
      where p.reservation_id = r.id
        and p.provider_payment_id = $1
      returning r.id as "reservationId"
    `,
    [providerPaymentId]
  );

  if (rows.length === 0) {
    return { confirmed: false };
  }

  await query(
    "update reservations set status = 'confirmed', updated_at = now() where id = $1",
    [rows[0].reservationId]
  );

  return { confirmed: true, reservation: { id: rows[0].reservationId } };
}

module.exports = {
  listCategories,
  getAvailability,
  createReservation,
  savePayment,
  confirmReservationByPayment
};
