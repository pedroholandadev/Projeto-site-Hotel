require("dotenv").config();

const path = require("path");
const cors = require("cors");
const express = require("express");
const { createRoutes } = require("./api/routes");

const app = express();
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || "127.0.0.1";

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));
app.use("/api", createRoutes());

app.get("*", (request, response) => {
  response.sendFile(path.join(__dirname, "index.html"));
});

if (require.main === module) {
  app.listen(port, host, () => {
    console.log(`Servidor rodando em http://${host}:${port}/`);
  });
}

module.exports = app;
