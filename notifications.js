async function notifyReservationConfirmed(reservation) {
  await Promise.all([
    sendWhatsApp(reservation),
    sendEmail(reservation)
  ]);
}

async function sendWhatsApp(reservation) {
  if (!process.env.WHATSAPP_API_URL || !process.env.WHATSAPP_API_TOKEN) {
    console.log(`[notificacao] WhatsApp simulado para reserva ${reservation.id}`);
    return;
  }

  await fetch(process.env.WHATSAPP_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.WHATSAPP_API_TOKEN}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      reservationId: reservation.id,
      message: `Pagamento aprovado. Reserva ${reservation.id} confirmada.`
    })
  });
}

async function sendEmail(reservation) {
  if (!process.env.EMAIL_API_URL || !process.env.EMAIL_API_TOKEN) {
    console.log(`[notificacao] E-mail simulado para reserva ${reservation.id}`);
    return;
  }

  await fetch(process.env.EMAIL_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.EMAIL_API_TOKEN}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      reservationId: reservation.id,
      subject: "Reserva confirmada",
      message: `Seu pagamento foi aprovado e a reserva ${reservation.id} esta confirmada.`
    })
  });
}

module.exports = {
  notifyReservationConfirmed
};
