/**
 * ============================================
 * RUTAS DE USUARIOS
 * Easy Stock Control
 * ============================================
 */

const express = require('express');
const router = express.Router();
const { pool } = require('../config/database');
const { verificarRol } = require('../middleware/auth');

/**
 * GET /api/usuarios
 * Listar todos los usuarios
 * Seguridad: Solo Super Admin
 */
router.get('/', verificarRol(['super admin']), async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, rol, nombre_de_usuario FROM usuarios ORDER BY id ASC');
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/usuarios
 * Crear un nuevo usuario
 * Seguridad: Solo Super Admin
 */
router.post('/', verificarRol(['super admin']), async (req, res) => {
  try {
    const { nombre_de_usuario, clave, rol } = req.body;

    // Validar datos
    if (!nombre_de_usuario || !clave || !rol) {
      return res.status(400).json({ success: false, error: 'Todos los campos son obligatorios' });
    }

    // Validar parámetros de seguridad de la contraseña
    if (clave.length < 8) {
      return res.status(400).json({ success: false, error: 'La contraseña debe tener al menos 8 caracteres' });
    }
    if (!/[A-Z]/.test(clave)) {
      return res.status(400).json({ success: false, error: 'La contraseña debe contener al menos una letra mayúscula' });
    }
    if (!/[0-9]/.test(clave)) {
      return res.status(400).json({ success: false, error: 'La contraseña debe contener al menos un número' });
    }

    // Verificar si el usuario ya existe
    const [existente] = await pool.query('SELECT id FROM usuarios WHERE nombre_de_usuario = ?', [nombre_de_usuario]);
    if (existente.length > 0) {
      return res.status(400).json({ success: false, error: 'El nombre de usuario ya existe' });
    }

    // Generar ID manual (MAX + 1)
    const [maxIdResult] = await pool.query('SELECT MAX(id) as maxId FROM usuarios');
    const nextId = (maxIdResult[0].maxId || 0) + 1;

    // Insertar usuario
    await pool.query(
      'INSERT INTO usuarios (id, rol, nombre_de_usuario, clave) VALUES (?, ?, ?, ?)',
      [nextId, rol, nombre_de_usuario, clave]
    );

    res.json({ success: true, message: 'Usuario creado correctamente' });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * DELETE /api/usuarios/:id
 * Eliminar un usuario por ID
 * Seguridad: Solo Super Admin
 */
router.delete('/:id', verificarRol(['super admin']), async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM usuarios WHERE id = ?', [id]);
    res.json({ success: true, message: 'Usuario eliminado correctamente' });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
