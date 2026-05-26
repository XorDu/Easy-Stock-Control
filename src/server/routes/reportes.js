/**
 * ============================================
 * RUTAS DE REPORTES
 * Easy Stock Control
 * ============================================
 */

const express = require('express');
const router = express.Router();
const { pool } = require('../config/database');
const { verificarRol } = require('../middleware/auth');

/**
 * GET /api/reportes/top-ventas
 * Obtener top de productos más vendidos
 * Seguridad: Solo Admin y Super Admin
 */
router.get('/top-ventas', verificarRol(['admin', 'super admin']), async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT 
        p.id as producto_id,
        p.nombre as producto_nombre,
        p.unidad,
        COUNT(s.id) as total_ventas,
        SUM(s.cantidad) as cantidad_total
      FROM salidas s
      LEFT JOIN productos p ON s.producto_id = p.id
      WHERE s.motivo = 'venta'
      GROUP BY p.id, p.nombre, p.unidad
      ORDER BY cantidad_total DESC
      LIMIT 20
    `);

    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/reportes/resumen
 * Obtener resumen general del inventario
 * Seguridad: Admin, Super Admin y Usuarios (us)
 */
router.get('/resumen', verificarRol(['us', 'admin', 'super admin']), async (req, res) => {
  try {
    const [productos] = await pool.query('SELECT COUNT(*) as total FROM productos WHERE stock > 0');
    const [lotes] = await pool.query(`
      SELECT COUNT(*) as total_lotes FROM (
        SELECT l.id
        FROM lotes l
        LEFT JOIN entradas e ON l.id = e.lote_id
        GROUP BY l.id
        HAVING COALESCE(SUM(e.cantidad), 0) > 0
      ) as active_lotes
    `);
    const [bajos] = await pool.query('SELECT COUNT(*) as bajos FROM productos WHERE stock > 0 AND stock < 10');

    res.json({
      success: true,
      data: {
        total: productos[0].total,
        total_lotes: lotes[0].total_lotes,
        bajos: bajos[0].bajos
      }
    });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
