const express = require('express');
const router  = express.Router();
const pool    = require('../db/database');

// ─── OPERACIONES ─────────────────────────────────────────────────────────────

// GET /investments/transactions — Historial de operaciones
router.get('/transactions', async (req, res) => {
  try {
    const { asset_id, operation } = req.query;
    let query = `
      SELECT
        it.id, it.operation, it.quantity, it.price,
        it.currency, it.date, it.notes,
        a.symbol, a.name AS asset_name, a.type AS asset_type
      FROM investment_transactions it
      JOIN assets a ON it.asset_id = a.id
      WHERE 1=1
    `;
    const params = [];
    let i = 1;

    if (asset_id)  { query += ` AND it.asset_id = $${i++}`;   params.push(asset_id); }
    if (operation) { query += ` AND it.operation = $${i++}`;  params.push(operation); }

    query += ' ORDER BY it.date DESC, it.id DESC';

    const { rows } = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /investments/transactions — Registrar compra o venta
router.post('/transactions', async (req, res) => {
  try {
    const { asset_id, operation, quantity, price, currency, date, notes } = req.body;

    if (!asset_id || !operation || !quantity || !price || !currency) {
      return res.status(400).json({ error: 'asset_id, operation, quantity, price y currency son obligatorios' });
    }
    if (!['buy', 'sell'].includes(operation)) {
      return res.status(400).json({ error: 'operation debe ser "buy" o "sell"' });
    }
    if (!['ARS', 'USD'].includes(currency)) {
      return res.status(400).json({ error: 'currency debe ser "ARS" o "USD"' });
    }

    const { rows: asset } = await pool.query(
      'SELECT id FROM assets WHERE id = $1', [asset_id]
    );
    if (asset.length === 0) {
      return res.status(400).json({ error: 'El activo no existe' });
    }

    const { rows } = await pool.query(
      `INSERT INTO investment_transactions
         (asset_id, operation, quantity, price, currency, date, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [
        asset_id,
        operation,
        Number(quantity),
        Number(price),
        currency,
        date ?? new Date().toISOString().split('T')[0],
        notes ?? null,
      ]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /investments/transactions/:id — Editar operación
router.put('/transactions/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { asset_id, operation, quantity, price, currency, date, notes } = req.body;

    const { rows: existing } = await pool.query(
      'SELECT id FROM investment_transactions WHERE id = $1', [id]
    );
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Operación no encontrada' });
    }
    if (!['buy', 'sell'].includes(operation)) {
      return res.status(400).json({ error: 'operation debe ser "buy" o "sell"' });
    }

    await pool.query(
      `UPDATE investment_transactions
       SET asset_id=$1, operation=$2, quantity=$3, price=$4,
           currency=$5, date=$6, notes=$7
       WHERE id=$8`,
      [asset_id, operation, Number(quantity), Number(price), currency, date, notes ?? null, id]
    );
    res.json({ message: 'Operación actualizada correctamente' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /investments/transactions/:id
router.delete('/transactions/:id', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id FROM investment_transactions WHERE id = $1', [req.params.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Operación no encontrada' });
    }
    await pool.query(
      'DELETE FROM investment_transactions WHERE id = $1', [req.params.id]
    );
    res.json({ message: 'Operación eliminada correctamente' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── CARTERA ─────────────────────────────────────────────────────────────────

// GET /investments/portfolio — Cartera con precio promedio y P&L
router.get('/portfolio', async (req, res) => {
  try {
    // Calcula posicion y precio promedio por activo
    const { rows: positions } = await pool.query(`
      SELECT
        a.id          AS asset_id,
        a.symbol,
        a.name        AS asset_name,
        a.type        AS asset_type,

        -- Cantidad actual (compras - ventas)
        SUM(CASE WHEN it.operation = 'buy'  THEN it.quantity ELSE -it.quantity END)
          AS quantity_held,

        -- Precio promedio ponderado de compra
        SUM(CASE WHEN it.operation = 'buy' THEN it.quantity * it.price ELSE 0 END) /
        NULLIF(SUM(CASE WHEN it.operation = 'buy' THEN it.quantity ELSE 0 END), 0)
          AS avg_buy_price,

        -- Inversion total
        SUM(CASE WHEN it.operation = 'buy' THEN it.quantity * it.price ELSE 0 END)
          AS total_invested,

        -- Moneda predominante
        MODE() WITHIN GROUP (ORDER BY it.currency) AS currency

      FROM investment_transactions it
      JOIN assets a ON it.asset_id = a.id
      GROUP BY a.id, a.symbol, a.name, a.type
      HAVING SUM(CASE WHEN it.operation = 'buy' THEN it.quantity ELSE -it.quantity END) > 0
    `);

    // Agrega campos numericos correctamente casteados
    // El precio actual se calcula en el frontend con las APIs de mercado
    const portfolio = positions.map(p => ({
      asset_id:       p.asset_id,
      symbol:         p.symbol,
      asset_name:     p.asset_name,
      asset_type:     p.asset_type,
      quantity_held:  Number(p.quantity_held),
      avg_buy_price:  Number(p.avg_buy_price),
      total_invested: Number(p.total_invested),
      currency:       p.currency,
    }));

    res.json(portfolio);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── PLAZOS FIJOS ────────────────────────────────────────────────────────────

// GET /investments/fixed-terms
router.get('/fixed-terms', async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT *,
        -- Interes generado hasta hoy o hasta vencimiento
        ROUND(
          amount * (rate / 100) *
          (LEAST(CURRENT_DATE, end_date) - start_date) / 365
        , 2) AS interest_earned,

        -- Estado
        CASE
          WHEN CURRENT_DATE >= end_date THEN 'vencido'
          ELSE 'activo'
        END AS status,

        -- Dias restantes
        GREATEST(end_date - CURRENT_DATE, 0) AS days_remaining

      FROM fixed_terms
      ORDER BY end_date ASC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /investments/fixed-terms
router.post('/fixed-terms', async (req, res) => {
  try {
    const { bank, amount, rate, start_date, end_date, currency, notes } = req.body;

    if (!bank || !amount || !rate || !start_date || !end_date || !currency) {
      return res.status(400).json({ error: 'bank, amount, rate, start_date, end_date y currency son obligatorios' });
    }
    if (!['ARS', 'USD'].includes(currency)) {
      return res.status(400).json({ error: 'currency debe ser "ARS" o "USD"' });
    }
    if (new Date(end_date) <= new Date(start_date)) {
      return res.status(400).json({ error: 'end_date debe ser posterior a start_date' });
    }

    const { rows } = await pool.query(
      `INSERT INTO fixed_terms (bank, amount, rate, start_date, end_date, currency, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [bank, Number(amount), Number(rate), start_date, end_date, currency, notes ?? null]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /investments/fixed-terms/:id
router.put('/fixed-terms/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { bank, amount, rate, start_date, end_date, currency, notes } = req.body;

    const { rows: existing } = await pool.query(
      'SELECT id FROM fixed_terms WHERE id = $1', [id]
    );
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Plazo fijo no encontrado' });
    }

    await pool.query(
      `UPDATE fixed_terms
       SET bank=$1, amount=$2, rate=$3, start_date=$4, end_date=$5, currency=$6, notes=$7
       WHERE id=$8`,
      [bank, Number(amount), Number(rate), start_date, end_date, currency, notes ?? null, id]
    );
    res.json({ message: 'Plazo fijo actualizado correctamente' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /investments/fixed-terms/:id
router.delete('/fixed-terms/:id', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id FROM fixed_terms WHERE id = $1', [req.params.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Plazo fijo no encontrado' });
    }
    await pool.query('DELETE FROM fixed_terms WHERE id = $1', [req.params.id]);
    res.json({ message: 'Plazo fijo eliminado correctamente' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;