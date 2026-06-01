const app = require("../server");

const port = 4180;
const host = "127.0.0.1";

const server = app.listen(port, host, async () => {
  const baseUrl = `http://${host}:${port}`;

  try {
    const health = await fetch(`${baseUrl}/api/health`);
    const availability = await fetch(
      `${baseUrl}/api/availability?checkin=2026-06-10&checkout=2026-06-12&guests=2`
    );
    const reservation = await fetch(`${baseUrl}/api/reservations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        categoryId: "casal-standard",
        checkin: "2026-06-20",
        checkout: "2026-06-22",
        guests: 2,
        notes: "Teste automatico",
        guest: {
          name: "Hospede Teste",
          phone: "(11) 99999-9999",
          document: "123.456.789-00"
        }
      })
    });

    if (!health.ok || !availability.ok || reservation.status !== 201) {
      throw new Error("Smoke test falhou");
    }

    console.log("Smoke test OK");
  } finally {
    server.close();
  }
});
