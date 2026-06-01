async function createPayment({ reservation, guest, category }) {
  const provider = process.env.PAYMENT_PROVIDER || "mock";

  if (provider === "mercado_pago" && process.env.MERCADO_PAGO_ACCESS_TOKEN) {
    return createMercadoPagoPayment({ reservation, guest, category });
  }

  if (provider === "asaas" && process.env.ASAAS_API_KEY) {
    return createAsaasPayment({ reservation, guest, category });
  }

  return {
    reservationId: reservation.id,
    provider: "mock",
    providerPaymentId: `mock-${reservation.id}`,
    status: "pending",
    amount: reservation.total,
    pixQrCode: `PIX-SIMULADO-${reservation.id}`,
    paymentUrl: `${process.env.PUBLIC_BASE_URL || "http://127.0.0.1:4173"}/?reserva=${reservation.id}`
  };
}

async function createMercadoPagoPayment({ reservation, guest, category }) {
  const response = await fetch("https://api.mercadopago.com/v1/payments", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.MERCADO_PAGO_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
      "X-Idempotency-Key": reservation.id
    },
    body: JSON.stringify({
      transaction_amount: Number(reservation.total),
      description: `Reserva ${category.name}`,
      payment_method_id: "pix",
      payer: {
        first_name: guest.name,
        email: guest.email || "hospede@example.com"
      },
      external_reference: reservation.id,
      notification_url: `${process.env.PUBLIC_BASE_URL}/api/webhooks/mercado-pago`
    })
  });

  if (!response.ok) {
    throw new Error("Falha ao criar pagamento no Mercado Pago");
  }

  const data = await response.json();

  return {
    reservationId: reservation.id,
    provider: "mercado_pago",
    providerPaymentId: String(data.id),
    status: data.status || "pending",
    amount: reservation.total,
    pixQrCode: data.point_of_interaction?.transaction_data?.qr_code || "",
    paymentUrl: data.point_of_interaction?.transaction_data?.ticket_url || ""
  };
}

async function createAsaasPayment({ reservation, guest, category }) {
  const response = await fetch("https://api.asaas.com/v3/payments", {
    method: "POST",
    headers: {
      access_token: process.env.ASAAS_API_KEY,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      customer: guest.providerCustomerId,
      billingType: "PIX",
      value: Number(reservation.total),
      dueDate: reservation.checkin,
      description: `Reserva ${category.name}`,
      externalReference: reservation.id
    })
  });

  if (!response.ok) {
    throw new Error("Falha ao criar pagamento no Asaas");
  }

  const data = await response.json();

  return {
    reservationId: reservation.id,
    provider: "asaas",
    providerPaymentId: data.id,
    status: data.status || "pending",
    amount: reservation.total,
    pixQrCode: "",
    paymentUrl: data.invoiceUrl || ""
  };
}

function normalizeWebhook(provider, body) {
  if (provider === "mercado_pago") {
    return {
      providerPaymentId: String(body.data?.id || body.id || ""),
      status: body.status || body.action || "pending"
    };
  }

  if (provider === "asaas") {
    return {
      providerPaymentId: body.payment?.id || body.id || "",
      status: body.payment?.status || body.event || "pending"
    };
  }

  return {
    providerPaymentId: body.providerPaymentId,
    status: body.status
  };
}

module.exports = {
  createPayment,
  normalizeWebhook
};
