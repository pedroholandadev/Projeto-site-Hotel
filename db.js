const { Pool } = require("pg");

let pool = null;

function getPool() {
  if (!process.env.DATABASE_URL) {
    return null;
  }

  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_URL.includes("localhost")
        ? false
        : { rejectUnauthorized: false }
    });
  }

  return pool;
}

async function query(text, params = []) {
  const database = getPool();

  if (!database) {
    throw new Error("DATABASE_URL nao configurado");
  }

  const result = await database.query(text, params);
  return result.rows;
}

module.exports = {
  getPool,
  query
};
