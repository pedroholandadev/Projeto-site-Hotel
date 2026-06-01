const express = require("express");
const repository = require("./repository");
const { createPayment, normalizeWebhook } = require("./payments");
const { notifyReservationConfirmed } = require("./notifications");

function createRoutes() {
  const router = express.Router();

  router.get("/health", (request, response) => {
    response.json({ ok: true, database: Boolean(process.env.DATABASE_URL) });
  });

  router.get("/categories", async (request, response, next) => {
    try {
      response.json(await repository.listCategories());
    } catch (error) {
      next(error);
    }
  });

  router.get("/availability", async (request, response, next) => {
    try {
      const { checkin, checkout, guests } = request.query;
      const error = validateAvailabilityInput({ checkin, checkout, guests: Number(guests) });

      if (error) {
        response.status(400).json({ error });
        return;
      }

      response.json(
        await repository.getAvailability({
          checkin,
          checkout,
          guests: Number(guests)
        })
      );
    } catch (error) {
      next(error);
    }
  });

  router.post("/reservations", async (request, response, next) => {
    try {
      const payload = request.body;
      const error = validateReservationInput(payload);

      if (error) {
        response.status(400).json({ error });
        return;
      }

      const result = await repository.createReservation(payload);
      const payment = await createPayment({
        reservation: result.reservation,
        guest: payload.guest,
        category: result.category
      });
      const savedPayment = await repository.savePayment(payment);

      response.status(201).json({
        reservation: result.reservation,
        category: result.category,
        payment: savedPayment
      });
    } catch (error) {
      next(error);
    }
  });

  router.post("/webhooks/:provider", async (request, response, next) => {
    try {
      const webhook = normalizeWebhook(request.params.provider, request.body);
      const result = await repository.confirmReservationByPayment(
        webhook.providerPaymentId,
        webhook.status
      );

      if (result.confirmed) {
        await notifyReservationConfirmed(result.reservation);
      }

      response.json({ ok: true, confirmed: result.confirmed });
    } catch (error) {
      next(error);
    }
  });

  router.use((error, request, response, next) => {
    console.error(error);
    response.status(error.statusCode || 500).json({
      error: error.message || "Erro interno"
    });
  });

  return router;
}

function validateAvailabilityInput({ checkin, checkout, guests }) {
  if (!checkin || !checkout) {
    return "Informe check-in e check-out.";
  }

  if (Number.isNaN(guests) || guests < 1) {
    return "Informe uma quantidade valida de hospedes.";
  }

  if (new Date(`${checkout}T12:00:00`) <= new Date(`${checkin}T12:00:00`)) {
    return "O check-out precisa ser depois do check-in.";
  }

  return "";
}

function validateReservationInput(payload) {
  const availabilityError = validateAvailabilityInput({
    checkin: payload.checkin,
    checkout: payload.checkout,
    guests: Number(payload.guests)
  });

  if (availabilityError) {
    return availabilityError;
  }

  if (!payload.categoryId) {
    return "Informe a categoria.";
  }

  if (!payload.guest?.name || !payload.guest?.phone || !payload.guest?.document) {
    return "Informe nome, telefone e CPF/CNPJ.";
  }

  return "";
}

module.exports = {
  createRoutes
};
