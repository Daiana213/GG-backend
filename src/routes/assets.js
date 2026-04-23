const express = require('express');
const router  = express.Router();
const pool    = require('../db/database');

//Listar todos (con filtro opcional por tipo)
router.get('/', async (req, res) => {
  try {
    const { type } = req.query;
    let query  = 'SELECT * FROM assets';
    const params = [];

    if (type) {
      query += ' WHERE type = $1';
      params.push(type);
    }

    query += ' ORDER BY type, symbol';
    const { rows } = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Agregar activo nuevo
router.post('/', async (req, res) => {
  try {
    const { symbol, name, type } = req.body;

    if (!symbol || !name || !type) {
      return res.status(400).json({ error: 'symbol, name y type son obligatorios' });
    }

    const validTypes = ['crypto', 'stock_us', 'stock_ar', 'bond', 'plazo_fijo'];
    if (!validTypes.includes(type)) {
      return res.status(400).json({ error: `type debe ser uno de: ${validTypes.join(', ')}` });
    }

    const { rows } = await pool.query(
      `INSERT INTO assets (symbol, name, type)
       VALUES ($1, $2, $3) RETURNING *`,
      [symbol.toUpperCase(), name, type]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') {   // unique violation
      return res.status(400).json({ error: 'Ya existe un activo con ese símbolo' });
    }
    res.status(500).json({ error: err.message });
  }
});

// Eliminar activo
router.delete('/:id', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id FROM assets WHERE id = $1', [req.params.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Activo no encontrado' });
    }
    await pool.query('DELETE FROM assets WHERE id = $1', [req.params.id]);
    res.json({ message: 'Activo eliminado correctamente' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;