const express = require('express');
const router  = express.Router();
const pool    = require('../db/database');

// GET /categories
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM categories ORDER BY name ASC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /categories
router.post('/', async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'El nombre es obligatorio' });

    const { rows: existing } = await pool.query(
      'SELECT id FROM categories WHERE LOWER(name) = LOWER($1)', [name]
    );
    if (existing.length > 0) {
      return res.status(400).json({ error: 'Ya existe una categoría con ese nombre' });
    }

    const { rows } = await pool.query(
      'INSERT INTO categories (name) VALUES ($1) RETURNING *', [name]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /categories/:id
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'El nombre es obligatorio' });

    const { rows: existing } = await pool.query(
      'SELECT id FROM categories WHERE id = $1', [id]
    );
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Categoría no encontrada' });
    }

    const { rows: duplicate } = await pool.query(
      'SELECT id FROM categories WHERE LOWER(name) = LOWER($1) AND id != $2', [name, id]
    );
    if (duplicate.length > 0) {
      return res.status(400).json({ error: 'Ya existe una categoría con ese nombre' });
    }

    await pool.query('UPDATE categories SET name = $1 WHERE id = $2', [name, id]);
    res.json({ message: 'Categoría actualizada correctamente' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /categories/:id
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const { rows: existing } = await pool.query(
      'SELECT id FROM categories WHERE id = $1', [id]
    );
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Categoría no encontrada' });
    }

    const { rows: hasTransactions } = await pool.query(
      'SELECT id FROM transactions WHERE category_id = $1 LIMIT 1', [id]
    );
    if (hasTransactions.length > 0) {
      return res.status(400).json({
        error: 'No se puede eliminar una categoría que tiene transacciones asociadas'
      });
    }

    await pool.query('DELETE FROM categories WHERE id = $1', [id]);
    res.json({ message: 'Categoría eliminada correctamente' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;