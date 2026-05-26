/**
 * ============================================
 * RUTAS DE LOTES
 * Easy Stock Control
 * ============================================
 */

const express = require('express');
const router = express.Router();
const { pool } = require('../config/database');
const { verificarRol } = require('../middleware/auth');

/**
 * GET /api/lotes
 * Obtener todos los lotes con stock
 * Seguridad: Admin, Super Admin y Usuarios (us)
 */
router.get('/', verificarRol(['us', 'admin', 'super admin']), async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT 
        l.id,
        l.producto_id,
        l.numero_lote,
        l.proveedor,
        l.fecha_vencimiento,
        l.created_at,
        p.nombre as producto_nombre,
        p.unidad,
        COALESCE(SUM(e.cantidad), 0) as stock
      FROM lotes l
      LEFT JOIN productos p ON l.producto_id = p.id
      LEFT JOIN entradas e ON l.id = e.lote_id
      GROUP BY l.id, l.producto_id, l.numero_lote, l.proveedor, l.fecha_vencimiento, l.created_at, p.nombre, p.unidad
      HAVING stock > 0
      ORDER BY p.nombre, l.numero_lote
    `);
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/lotes/producto/:producto_id
 * Obtener lotes de un producto específico
 * Seguridad: Admin, Super Admin y Usuarios (us)
 */
router.get('/producto/:producto_id', verificarRol(['us', 'admin', 'super admin']), async (req, res) => {
  try {
    const { producto_id } = req.params;

    const [lotes] = await pool.query(`
      SELECT 
        l.id,
        l.producto_id,
        l.numero_lote,
        l.proveedor,
        l.fecha_vencimiento,
        l.created_at,
        p.nombre as producto_nombre,
        p.unidad,
        COALESCE(SUM(e.cantidad), 0) as stock
      FROM lotes l
      LEFT JOIN productos p ON l.producto_id = p.id
      LEFT JOIN entradas e ON l.id = e.lote_id
      WHERE l.producto_id = ?
      GROUP BY l.id, l.producto_id, l.numero_lote, l.proveedor, l.fecha_vencimiento, l.created_at, p.nombre, p.unidad
      HAVING stock > 0
      ORDER BY l.numero_lote
    `, [producto_id]);

    const [productos] = await pool.query(
      'SELECT id, nombre, stock, unidad FROM productos WHERE id = ?',
      [producto_id]
    );

    res.json({
      success: true,
      data: {
        producto: productos[0] || null,
        lotes: lotes
      }
    });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/lotes/verificar
 * Verificar si un número de lote ya existe
 * Seguridad: Admin y Super Admin
 */
router.get('/verificar', verificarRol(['admin', 'super admin']), async (req, res) => {
  try {
    const { numero_lote, producto_nombre } = req.query;

    if (!numero_lote || numero_lote.trim() === '') {
      return res.json({ success: true, existe: false });
    }

    const loteNormalizado = numero_lote.trim();

    // Si se proporciona el nombre del producto, buscar por producto específico
    if (producto_nombre && producto_nombre.trim() !== '') {
      const productoNormalizado = producto_nombre.trim();

      const [productos] = await pool.query(
        'SELECT id FROM productos WHERE TRIM(LOWER(nombre)) = TRIM(LOWER(?))',
        [productoNormalizado]
      );

      if (productos.length > 0) {
        const [lotes] = await pool.query(
          'SELECT id, numero_lote, proveedor FROM lotes WHERE producto_id = ? AND TRIM(LOWER(numero_lote)) = TRIM(LOWER(?))',
          [productos[0].id, loteNormalizado]
        );

        return res.json({
          success: true,
          existe: lotes.length > 0,
          datos: lotes.length > 0 ? {
            numero_lote: lotes[0].numero_lote,
            proveedor: lotes[0].proveedor
          } : null
        });
      }
    }

    // Buscar si el lote existe en cualquier producto
    const [lotes] = await pool.query(
      'SELECT id, numero_lote, proveedor FROM lotes WHERE TRIM(LOWER(numero_lote)) = TRIM(LOWER(?))',
      [loteNormalizado]
    );

    res.json({
      success: true,
      existe: lotes.length > 0,
      datos: lotes.length > 0 ? {
        numero_lote: lotes[0].numero_lote,
        proveedor: lotes[0].proveedor
      } : null
    });
  } catch (error) {
    console.error('Error verificando lote:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
