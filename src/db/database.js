require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  host:     process.env.DB_HOST,
  port:     process.env.DB_PORT,
  database: process.env.DB_NAME,
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

const initialize = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "user" (
      id        SERIAL PRIMARY KEY,
      name      TEXT NOT NULL,
      lastname  TEXT NOT NULL,
      age       INTEGER NOT NULL CHECK(age > 0),
      phone     TEXT,
      email     TEXT
    );

    CREATE TABLE IF NOT EXISTS categories (
      id    SERIAL PRIMARY KEY,
      name  TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id          SERIAL PRIMARY KEY,
      category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      amount      NUMERIC(12,2) NOT NULL CHECK(amount > 0),
      type        TEXT NOT NULL CHECK(type IN ('expense','income')),
      description TEXT,
      date        DATE NOT NULL DEFAULT CURRENT_DATE
    );

    CREATE TABLE IF NOT EXISTS assets (
      id      SERIAL PRIMARY KEY,
      symbol  TEXT NOT NULL UNIQUE,
      name    TEXT NOT NULL,
      type    TEXT NOT NULL CHECK(type IN ('crypto','stock_us','stock_ar','bond','plazo_fijo'))
    );

    CREATE TABLE IF NOT EXISTS investment_transactions (
      id        SERIAL PRIMARY KEY,
      asset_id  INTEGER REFERENCES assets(id) ON DELETE CASCADE,
      operation TEXT NOT NULL CHECK(operation IN ('buy','sell')),
      quantity  NUMERIC(18,8) NOT NULL CHECK(quantity > 0),
      price     NUMERIC(18,2) NOT NULL CHECK(price > 0),
      currency  TEXT NOT NULL CHECK(currency IN ('ARS','USD')),
      date      DATE NOT NULL DEFAULT CURRENT_DATE,
      notes     TEXT
    );

    CREATE TABLE IF NOT EXISTS fixed_terms (
      id         SERIAL PRIMARY KEY,
      bank       TEXT NOT NULL,
      amount     NUMERIC(12,2) NOT NULL CHECK(amount > 0),
      rate       NUMERIC(6,2) NOT NULL CHECK(rate > 0),
      start_date DATE NOT NULL,
      end_date   DATE NOT NULL,
      currency   TEXT NOT NULL CHECK(currency IN ('ARS','USD')),
      notes      TEXT
    );
  `);

  const seedCategories = ['Comida', 'Transporte', 'Salud', 'Entretenimiento', 'Viaje', 'Otro'];
  for (const name of seedCategories) {
    await pool.query(
      'INSERT INTO categories (name) VALUES ($1) ON CONFLICT (name) DO NOTHING',
      [name]
    );
  }

  // Seed de activos comunes
  const seedAssets = [
    { symbol: 'BTC',  name: 'Bitcoin',          type: 'crypto'   },
    { symbol: 'ETH',  name: 'Ethereum',          type: 'crypto'   },
    { symbol: 'SOL',  name: 'Solana',            type: 'crypto'   },
    { symbol: 'USDT', name: 'Tether',            type: 'crypto'   },
    { symbol: 'AAPL', name: 'Apple Inc.',        type: 'stock_us' },
    { symbol: 'MSFT', name: 'Microsoft',         type: 'stock_us' },
    { symbol: 'GOOGL',name: 'Alphabet (Google)', type: 'stock_us' },
    { symbol: 'NVDA', name: 'NVIDIA',            type: 'stock_us' },
    { symbol: 'GGAL', name: 'Grupo Galicia',     type: 'stock_ar' },
    { symbol: 'YPF',  name: 'YPF S.A.',          type: 'stock_ar' },
    { symbol: 'PAMP', name: 'Pampa Energia',     type: 'stock_ar' },
    { symbol: 'AL30', name: 'Bono AL30',         type: 'bond'     },
    { symbol: 'GD30', name: 'Bono GD30',         type: 'bond'     },
  ];

  for (const { symbol, name, type } of seedAssets) {
    await pool.query(
      `INSERT INTO assets (symbol, name, type)
       VALUES ($1, $2, $3) ON CONFLICT (symbol) DO NOTHING`,
      [symbol, name, type]
    );
  }

  console.log('Base de datos lista');
};

pool.connect()
  .then(() => {
    console.log('Conectado a PostgreSQL');
    return initialize();
  })
  .catch(err => {
    console.error('Error al conectar con PostgreSQL:', err.message);
    process.exit(1);
  });

module.exports = pool;