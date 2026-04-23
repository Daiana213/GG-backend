const express = require('express');
const router  = express.Router();
const pool    = require('../db/database');

// GET /user
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM "user" LIMIT 1');
    if (rows.length === 0) {
      return res.status(404).json({ error: 'No hay ningún usuario registrado' });
    }
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /user
router.post('/', async (req, res) => {
  try {
    const { rows: existing } = await pool.query('SELECT id FROM "user" LIMIT 1');
    if (existing.length > 0) {
      return res.status(400).json({ error: 'Ya existe un usuario registrado' });
    }

    const { name, lastname, age, phone, email } = req.body;
    if (!name || !lastname || !age) {
      return res.status(400).json({ error: 'name, lastname y age son obligatorios' });
    }

    const { rows } = await pool.query(
      `INSERT INTO "user" (name, lastname, age, phone, email)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [name, lastname, Number(age), phone ?? null, email ?? null]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /user
router.put('/', async (req, res) => {
  try {
    const { rows: existing } = await pool.query('SELECT id FROM "user" LIMIT 1');
    if (existing.length === 0) {
      return res.status(404).json({ error: 'No hay ningún usuario registrado' });
    }

    const { name, lastname, age, phone, email } = req.body;
    if (!name || !lastname || !age) {
      return res.status(400).json({ error: 'name, lastname y age son obligatorios' });
    }

    await pool.query(
      `UPDATE "user"
       SET name=$1, lastname=$2, age=$3, phone=$4, email=$5
       WHERE id=$6`,
      [name, lastname, Number(age), phone ?? null, email ?? null, existing[0].id]
    );

    res.json({ message: 'Usuario actualizado correctamente' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;