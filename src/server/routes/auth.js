/**
 * ============================================
 * RUTAS DE AUTENTICACIÓN
 * Easy Stock Control
 * ============================================
 */

const express = require('express');
const router = express.Router();
const { pool } = require('../config/database');

/**
 * POST /api/auth/login
 * Iniciar sesión de usuario
 */
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    // Buscar usuario en la base de datos
    const [usuarios] = await pool.query(
      'SELECT id, rol, nombre_de_usuario FROM usuarios WHERE nombre_de_usuario = ? AND clave = ?',
      [username, password]
    );

    if (usuarios.length > 0) {
      res.json({
        success: true,
        user: {
          id: usuarios[0].id,
          rol: usuarios[0].rol,
          nombre_de_usuario: usuarios[0].nombre_de_usuario
        }
      });
    } else {
      res.status(401).json({ success: false, error: 'Usuario o contraseña incorrectos' });
    }
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
