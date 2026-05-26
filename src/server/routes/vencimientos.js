/**
 * ============================================
 * RUTAS DE VENCIMIENTOS
 * Easy Stock Control
 * ============================================
 */

const express = require('express');
const router = express.Router();
const { pool } = require('../config/database');
const { verificarRol } = require('../middleware/auth');

/**
 * GET /api/vencimientos
 * Obtener vencimientos por lote (vencidos y próximos a vencer)
 * Seguridad: Admin, Super Admin y Usuarios (us)
 */
router.get('/', verificarRol(['us', 'admin', 'super admin']), async (req, res) => {
  try {
    // Obtener fecha actual en timezone local (Caracas = UTC-4)
    const ahora = new Date();
    const hoyLocal = new Date(ahora.getTime() - (4 * 60 * 60 * 1000));
    const hoyStr = hoyLocal.toISOString().split('T')[0];

    // Calcular fecha en 30 días
    const en30Dias = new Date(hoyLocal.getTime() + (30 * 24 * 60 * 60 * 1000));
    const en30DiasStr = en30Dias.toISOString().split('T')[0];

    // Obtener lotes con su información
    const [rows] = await pool.query(`
      SELECT 
        l.id,
        l.producto_id,
        l.numero_lote,
        l.fecha_vencimiento,
        COALESCE(p.nombre, 'Producto sin nombre') as producto_nombre,
        COALESCE(p.unidad, 'unidades') as unidad,
        COALESCE(SUM(e.cantidad), 0) as stock
      FROM lotes l
      LEFT JOIN productos p ON l.producto_id = p.id
      LEFT JOIN entradas e ON l.id = e.lote_id
      WHERE l.fecha_vencimiento IS NOT NULL
      GROUP BY l.id, l.producto_id, l.numero_lote, l.fecha_vencimiento, p.nombre, p.unidad
      HAVING stock > 0
      ORDER BY l.fecha_vencimiento ASC
    `);

    const vencidos = [];
    const proximos = [];

    rows.forEach(item => {
      const vencimiento = item.fecha_vencimiento;

      let fechaVenc;
      if (vencimiento instanceof Date) {
        fechaVenc = new Date(vencimiento.getFullYear(), vencimiento.getMonth(), vencimiento.getDate());
      } else if (typeof vencimiento === 'string') {
        const partes = vencimiento.split('-');
        fechaVenc = new Date(parseInt(partes[0]), parseInt(partes[1]) - 1, parseInt(partes[2]));
      }

      if (!fechaVenc || isNaN(fechaVenc.getTime())) {
        return;
      }

      const fechaHoy = new Date(parseInt(hoyStr.split('-')[0]), parseInt(hoyStr.split('-')[1]) - 1, parseInt(hoyStr.split('-')[2]));
      const fecha30 = new Date(parseInt(en30DiasStr.split('-')[0]), parseInt(en30DiasStr.split('-')[1]) - 1, parseInt(en30DiasStr.split('-')[2]));

      if (fechaVenc.getTime() < fechaHoy.getTime()) {
        vencidos.push(item);
      } else if (fechaVenc.getTime() <= fecha30.getTime()) {
        proximos.push(item);
      }
    });

    res.json({ success: true, data: { vencidos, proximos } });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
