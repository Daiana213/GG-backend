const express = require('express');
const router  = express.Router();
const pool    = require('../db/database');

// GET /transactions
router.get('/', async (req, res) => {
  try {
    const { type, category_id, from, to } = req.query;

    let query = `
      SELECT
        t.id, t.amount, t.type, t.description,
        t.date, c.name AS category, t.category_id
      FROM transactions t
      LEFT JOIN categories c ON t.category_id = c.id
      WHERE 1=1
    `;
    const params = [];
    let i = 1;

    if (type)        { query += ` AND t.type = $${i++}`;          params.push(type); }
    if (category_id) { query += ` AND t.category_id = $${i++}`;   params.push(category_id); }
    if (from)        { query += ` AND t.date >= $${i++}`;         params.push(from); }
    if (to)          { query += ` AND t.date <= $${i++}`;         params.push(to); }

    query += ' ORDER BY t.date DESC, t.id DESC';

    const { rows } = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /transactions/summary
router.get('/summary', async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        COALESCE(SUM(CASE WHEN type = 'income'  THEN amount ELSE 0 END), 0) AS total_income,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS total_expense
      FROM transactions
    `);
    const { total_income, total_expense } = rows[0];
    res.json({
      total_income:  Number(total_income),
      total_expense: Number(total_expense),
      balance:       Number(total_income) - Number(total_expense),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /transactions/:id
router.get('/:id', async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT t.id, t.amount, t.type, t.description, t.date,
             c.name AS category, t.category_id
      FROM transactions t
      LEFT JOIN categories c ON t.category_id = c.id
      WHERE t.id = $1
    `, [req.params.id]);

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Transacción no encontrada' });
    }
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /transactions
router.post('/', async (req, res) => {
  try {
    const { category_id, amount, type, description, date } = req.body;

    if (!amount || !type) {
      return res.status(400).json({ error: 'amount y type son obligatorios' });
    }
    if (!['expense', 'income'].includes(type)) {
      return res.status(400).json({ error: 'type debe ser "expense" o "income"' });
    }
    if (Number(amount) <= 0) {
      return res.status(400).json({ error: 'El monto debe ser mayor a 0' });
    }
    if (category_id) {
      const { rows } = await pool.query(
        'SELECT id FROM categories WHERE id = $1', [category_id]
      );
      if (rows.length === 0) {
        return res.status(400).json({ error: 'La categoría no existe' });
      }
    }

    const { rows } = await pool.query(
      `INSERT INTO transactions (category_id, amount, type, description, date)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [
        category_id ?? null,
        Number(amount),
        type,
        description ?? null,
        date ?? new Date().toISOString().split('T')[0],
      ]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /transactions/:id
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { category_id, amount, type, description, date } = req.body;

    const { rows: existing } = await pool.query(
      'SELECT id FROM transactions WHERE id = $1', [id]
    );
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Transacción no encontrada' });
    }
    if (!amount || !type) {
      return res.status(400).json({ error: 'amount y type son obligatorios' });
    }
    if (!['expense', 'income'].includes(type)) {
      return res.status(400).json({ error: 'type debe ser "expense" o "income"' });
    }
    if (Number(amount) <= 0) {
      return res.status(400).json({ error: 'El monto debe ser mayor a 0' });
    }
    if (category_id) {
      const { rows } = await pool.query(
        'SELECT id FROM categories WHERE id = $1', [category_id]
      );
      if (rows.length === 0) {
        return res.status(400).json({ error: 'La categoría no existe' });
      }
    }

    await pool.query(
      `UPDATE transactions
       SET category_id=$1, amount=$2, type=$3, description=$4, date=$5
       WHERE id=$6`,
      [
        category_id ?? null,
        Number(amount),
        type,
        description ?? null,
        date ?? new Date().toISOString().split('T')[0],
        id,
      ]
    );
    res.json({ message: 'Transacción actualizada correctamente' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /transactions/:id
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { rows } = await pool.query(
      'SELECT id FROM transactions WHERE id = $1', [id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Transacción no encontrada' });
    }
    await pool.query('DELETE FROM transactions WHERE id = $1', [id]);
    res.json({ message: 'Transacción eliminada correctamente' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;