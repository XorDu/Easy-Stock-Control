// ============================================
// CONTROL FÁCIL - Servidor con MySQL
// ============================================

require('dotenv').config();
const express = require('express');
const mysql = require('mysql2/promise');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Configuración de MySQL
const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306'),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'control_facil',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
};

// Crear pool de conexiones
const pool = mysql.createPool(dbConfig);

// ============================================
// MIDDLEWARE DE SEGURIDAD
// ============================================

//Ahora implementaremos la seguridad en el servidor. Definiremos qué roles tienen permiso para cada acción crítica.
const verificarRol = (rolesPermitidos) => {
  return (req, res, next) => {
    const rolUsuario = req.headers['user-rol'];
    if (!rolesPermitidos.includes(rolUsuario)) {
      return res.status(403).json({ success: false, error: 'Acceso denegado: Permisos insuficientes.' });
    }
    next();
  };
};

// ============================================
// API ENTRADAS
// ============================================

// GET - Obtener entradas
// SEGURIDAD: Solo Admin y Super Admin pueden ver entradas (usuarios no)
app.get('/api/entradas', verificarRol(['admin', 'super admin']), async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT e.*, p.nombre as producto_nombre, l.numero_lote as lote, l.proveedor, l.fecha_vencimiento as lote_vencimiento
      FROM entradas e
      LEFT JOIN productos p ON e.producto_id = p.id
      LEFT JOIN lotes l ON e.lote_id = l.id
      ORDER BY e.id DESC LIMIT 20
    `);
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST - Crear entrada
/*Recepción de datos: Obtiene los detalles del producto (producto, cantidad, lote, etc.) que el usuario ingresó en el formulario del frontend.*/
// SEGURIDAD: Solo Admin y Super Admin pueden registrar entradas
app.post('/api/entradas', verificarRol(['admin', 'super admin']), async (req, res) => {
  try {
    const { producto, cantidad, unidad, lote, proveedor, fecha, vencimiento } = req.body;

    // Validar que la fecha de vencimiento no esté vacía
    if (!vencimiento) {
      return res.status(400).json({ success: false, error: 'La fecha de vencimiento es obligatoria.' });
    }
    
    // Validar que el lote no esté vacío
    if (!lote || lote.trim() === '') {
      return res.status(400).json({ success: false, error: 'El número de lote es obligatorio.' });
    }
    
    // Normalizar nombre del producto (trim y lowercase para comparación)
    /*Normalización: Limpia el nombre del producto (producto.trim()) y lo compara en la base de datos sin importar mayúsculas o minúsculas (TRIM(LOWER(nombre))). 
    Esto evita tener productos duplicados como "refresco" y "Refresco */
    const productoNormalizado = producto.trim();
    const loteNormalizado = lote.trim();
    
    // Insertar o actualizar producto
    // Primero verifica si el producto ya existe en la base de datos. Si existe, obtiene su ID. Si no existe, lo inserta y luego obtiene el ID generado automáticamente (insertId).
    let productoId;
    const [productos] = await pool.query(
      'SELECT id FROM productos WHERE TRIM(LOWER(nombre)) = TRIM(LOWER(?))',
      [productoNormalizado]
    );
    // Si el producto ya existe, usamos su ID. Si no, lo creamos y obtenemos el nuevo ID.
    if (productos.length > 0) {
      productoId = productos[0].id;
    } else {
      // Insertar nuevo producto con stock inicial 0 (se actualizará luego)
      const [result] = await pool.query(
        'INSERT INTO productos (nombre, stock, unidad, fecha_vencimiento) VALUES (?, 0, ?, ?)',
        [productoNormalizado, unidad, vencimiento]
      );
      // Obtener el ID del producto recién insertado
      productoId = result.insertId;
    }
    
    // Verificar o crear lote (con restricción UNIQUE para evitar duplicados)
    // La combinación producto_id + numero_lote es única, por lo que si ya existe
    // un lote con el mismo número para el mismo producto, se generará un error
    let loteId;
    const [lotesExistentes] = await pool.query(
      'SELECT id FROM lotes WHERE producto_id = ? AND TRIM(LOWER(numero_lote)) = TRIM(LOWER(?))',
      [productoId, loteNormalizado]
    );
    
    if (lotesExistentes.length > 0) {
      // El lote ya existe para este producto - ERROR por restricción relacional
      return res.status(400).json({ 
        success: false, 
        error: `El lote "${loteNormalizado}" ya está registrado para el producto "${productoNormalizado}". No se permiten lotes duplicados para el mismo producto.` 
      });
    } else {
      // Crear nuevo lote
      const [loteResult] = await pool.query(
        'INSERT INTO lotes (producto_id, numero_lote, proveedor, fecha_vencimiento) VALUES (?, ?, ?, ?)',
        [productoId, loteNormalizado, proveedor, vencimiento]
      );
      loteId = loteResult.insertId;
    }
    
    // Insertar entrada referenciando al lote
    //Aquí se registra la entrada específica con su cantidad, lote_id, fecha. 
    // Esto crea un historial detallado de cada movimiento de mercancía.
    const [entradaResult] = await pool.query(
      `INSERT INTO entradas (producto_id, lote_id, cantidad, unidad, fecha) 
       VALUES (?, ?, ?, ?, ?)`,
      [productoId, loteId, cantidad, unidad, fecha]
    );
    
    // Actualizar stock
    //Finalmente, se actualiza el stock del producto sumando la cantidad ingresada. 
    // Esto asegura que el inventario refleje correctamente la nueva cantidad disponible.
    await pool.query(
      'UPDATE productos SET stock = stock + ? WHERE id = ?',
      [cantidad, productoId]
    );
    //Si todo sale bien, se envía una respuesta JSON al frontend indicando que la operación 
    // fue exitosa y se incluye el ID de la nueva entrada para referencia futura.
    res.json({ success: true, message: 'Entrada registrada', id: entradaResult.insertId });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// DELETE - Eliminar entrada
//Este endpoint permite eliminar una entrada específica por su ID. Primero
// obtiene la entrada para conocer el producto y la cantidad asociada. Luego
// elimina la entrada de la base de datos y actualiza el stock del producto restando la cantidad eliminada
// Esto es útil para corregir errores o eliminar registros duplicados.
// SEGURIDAD: Solo Admin y Super Admin pueden eliminar entradas
app.delete('/api/entradas/:id', verificarRol(['admin', 'super admin']), async (req, res) => {
  try {
    const { id } = req.params;
    
    // Obtener la entrada para saber la cantidad y producto
    const [entrada] = await pool.query(
      'SELECT * FROM entradas WHERE id = ?',
      [id]
    );
    
    if (entrada.length === 0) {
      return res.status(404).json({ success: false, error: 'Entrada no encontrada' });
    }
    
    const { producto_id, cantidad } = entrada[0];
    
    // Eliminar la entrada
    await pool.query('DELETE FROM entradas WHERE id = ?', [id]);
    
    // Restar del stock
    await pool.query(
      'UPDATE productos SET stock = stock - ? WHERE id = ?',
      [cantidad, producto_id]
    );
    
    res.json({ success: true, message: 'Entrada eliminada' });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
//API SALIDAS: Esta sección del código es el controlador para registrar una salida de mercancía
// ============================================

// GET - Obtener salidas
// SEGURIDAD: Admin, Super Admin y Usuarios (us) pueden ver salidas
app.get('/api/salidas', verificarRol(['us', 'admin', 'super admin']), async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT s.*, p.nombre as producto_nombre 
      FROM salidas s
      LEFT JOIN productos p ON s.producto_id = p.id
      ORDER BY s.id DESC LIMIT 20
    `);
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST - Crear salida
// SEGURIDAD: Admin, Super Admin y Usuarios (us) pueden registrar salidas
app.post('/api/salidas', verificarRol(['us', 'admin', 'super admin']), async (req, res) => {
  try {
    const { producto_id, cantidad, motivo, lote_id } = req.body;
    
    // Verificar stock del producto
    const [productos] = await pool.query(
      'SELECT id, stock, nombre FROM productos WHERE id = ?',
      [producto_id]
    );
    
    if (productos.length === 0) {
      return res.status(400).json({ success: false, error: 'Producto no encontrado' });
    }
    
    // Verificar stock del lote si se proporciono
    if (lote_id) {
      const [lotes] = await pool.query(
        `SELECT l.id, COALESCE(SUM(e.cantidad), 0) as cantidad_total
         FROM lotes l
         LEFT JOIN entradas e ON l.id = e.lote_id
         WHERE l.id = ? AND l.producto_id = ?
         GROUP BY l.id`,
        [lote_id, producto_id]
      );
      
      if (lotes.length === 0 || lotes[0].cantidad_total < cantidad) {
        return res.status(400).json({ success: false, error: 'Stock del lote insuficiente' });
      }
    } else if (productos[0].stock < cantidad) {
      return res.status(400).json({ success: false, error: 'Stock insuficiente' });
    }
    
    // Insertar salida
    await pool.query(
      `INSERT INTO salidas (producto_id, cantidad, motivo, lote_id) VALUES (?, ?, ?, ?)`,
      [producto_id, cantidad, motivo, lote_id || null]
    );
    
    // Actualizar stock del lote o eliminarlo si llega a 0
    if (lote_id) {
      const [loteData] = await pool.query(
        `SELECT COALESCE(SUM(cantidad), 0) as cantidad_actual FROM entradas WHERE lote_id = ?`,
        [lote_id]
      );
      
      const cantidadActual = parseInt(loteData[0]?.cantidad_actual || 0);
      const nuevaCantidad = cantidadActual - cantidad;
      
      if (nuevaCantidad <= 0) {
        // Eliminar el lote si llega a 0
        await pool.query('DELETE FROM lotes WHERE id = ?', [lote_id]);
      } else {
        // Insertar una entrada negativa para reducir el lote
        await pool.query(
          `INSERT INTO entradas (producto_id, lote_id, cantidad, fecha) VALUES (?, ?, ?, CURRENT_DATE)`,
          [producto_id, lote_id, -cantidad]
        );
      }
    }
    
    // Actualizar stock general del producto
    await pool.query(
      'UPDATE productos SET stock = stock - ? WHERE id = ?',
      [cantidad, producto_id]
    );
    
    res.json({ success: true, message: 'Salida registrada' });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// API LOTES
// ============================================

// GET - Obtener todos los lotes
// SEGURIDAD: Admin, Super Admin y Usuarios (us) pueden ver lotes
app.get('/api/lotes', verificarRol(['us', 'admin', 'super admin']), async (req, res) => {
  try {
    // Obtener todos los lotes con el stock calculado por lote (sumando las entradas)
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

// GET - Obtener lotes de un producto específico
// SEGURIDAD: Admin, Super Admin y Usuarios (us) pueden ver lotes por producto
app.get('/api/lotes/producto/:producto_id', verificarRol(['us', 'admin', 'super admin']), async (req, res) => {
  try {
    const { producto_id } = req.params;
    
    // Obtener lotes del producto con stock calculado por lote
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
    
    // Obtener información del producto (stock total)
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

// GET - Obtener inventario agrupado por producto
// SEGURIDAD: Admin, Super Admin y Usuarios (us) pueden ver inventario
app.get('/api/inventario', verificarRol(['us', 'admin', 'super admin']), async (req, res) => {
  try {
    // Obtener productos con sus lotes
    const [productos] = await pool.query(`
      SELECT DISTINCT p.id, p.nombre, p.stock, p.unidad
      FROM productos p
      WHERE p.stock > 0
      ORDER BY p.nombre
    `);
    
    // Para cada producto, obtener el conteo de lotes
    const productosConLotes = await Promise.all(productos.map(async (producto) => {
      const [lotes] = await pool.query(`
        SELECT COUNT(*) as total_lotes FROM (
          SELECT l.id
          FROM lotes l
          LEFT JOIN entradas e ON l.id = e.lote_id
          WHERE l.producto_id = ?
          GROUP BY l.id
          HAVING COALESCE(SUM(e.cantidad), 0) > 0
        ) as active_lotes
      `, [producto.id]);
      return {
        ...producto,
        total_lotes: lotes[0]?.total_lotes || 0
      };
    }));
    
    res.json({ success: true, data: productosConLotes });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// API VALIDACIÓN LOTES
// ============================================

// GET - Verificar si un número de lote ya existe
// SEGURIDAD: Admin y Super Admin pueden verificar lotes
app.get('/api/lotes/verificar', verificarRol(['admin', 'super admin']), async (req, res) => {
  try {
    const { numero_lote, producto_nombre } = req.query;
    
    if (!numero_lote || numero_lote.trim() === '') {
      return res.json({ success: true, existe: false });
    }
    
    const loteNormalizado = numero_lote.trim();
    
    // Si se proporciona el nombre del producto, buscar por producto específico
    if (producto_nombre && producto_nombre.trim() !== '') {
      const productoNormalizado = producto_nombre.trim();
      
      // Verificar si el producto existe
      const [productos] = await pool.query(
        'SELECT id FROM productos WHERE TRIM(LOWER(nombre)) = TRIM(LOWER(?))',
        [productoNormalizado]
      );
      
      if (productos.length > 0) {
        // Verificar si el lote ya existe para este producto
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
    
    // Buscar si el lote existe en cualquier producto (sin filtrar por producto)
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

// GET - Obtener resumen
// SEGURIDAD: Admin, Super Admin y Usuarios (us) pueden ver resumen
app.get('/api/resumen', verificarRol(['us', 'admin', 'super admin']), async (req, res) => {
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

// ============================================
// API VENCIMIENTOS
// ============================================

// GET - Obtener vencimientos por lote
// SEGURIDAD: Admin, Super Admin y Usuarios (us) pueden ver vencimientos
app.get('/api/vencimientos', verificarRol(['us', 'admin', 'super admin']), async (req, res) => {
  try {
    // Obtener fecha actual en timezone local (Caracas = UTC-4)
    const ahora = new Date();
    const hoyLocal = new Date(ahora.getTime() - (4 * 60 * 60 * 1000));
    const hoyStr = hoyLocal.toISOString().split('T')[0];
    
    // Calcular fecha en 30 días
    const en30Dias = new Date(hoyLocal.getTime() + (30 * 24 * 60 * 60 * 1000));
    const en30DiasStr = en30Dias.toISOString().split('T')[0];
    
    // Obtener lotes con su información (usando la tabla lotes directamente)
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
    
    console.log('Vencimientos query result:', rows);
    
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
        console.log('Invalid date for item:', item);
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

// ============================================
// API LOGIN
// ============================================

app.post('/api/login', async (req, res) => {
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

// ============================================
// API PRODUCTOS (para selectores)
// ============================================

// GET - Obtener productos para selector
// SEGURIDAD: Admin, Super Admin y Usuarios (us) pueden ver productos
app.get('/api/productos', verificarRol(['us', 'admin', 'super admin']), async (req, res) => {
  try { // Este endpoint proporciona al frontend una lista de productos con stock disponible para llenar los selectores en los formularios de entradas y salidas.
    const [rows] = await pool.query(`
      SELECT id, nombre, stock, unidad 
      FROM productos 
      WHERE stock > 0
      ORDER BY nombre
    `);
    // La consulta SQL selecciona los campos id, nombre, stock y unidad de la tabla productos, pero solo aquellos productos que tienen stock mayor a 0.
    // Esto es importante para que el usuario no intente registrar una salida de un producto que no tiene existencias.
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// DELETE - Eliminar producto
//Este endpoint permite eliminar un producto específico por su ID siempre y cuando no tenga salidas registradas. 
// Primero verifica si hay salidas asociadas al producto. Si las hay, bloquea la eliminación y responde con un error.
//  Si no hay salidas, elimina las entradas asociadas y luego el producto en sí. 
// Esto es crucial para mantener la integridad de los datos y evitar inconsistencias en el historial de movimientos.
// SEGURIDAD: Solo Super Admin puede eliminar productos del catálogo
app.delete('/api/productos/:id', verificarRol(['super admin']), async (req, res) => {
  try {
    const { id } = req.params; // Obtener el ID del producto a eliminar desde los parámetros de la URL
    
    // Verificar si hay salidas asociadas
    // Antes de eliminar un producto, es fundamental verificar si existen salidas registradas para ese producto.
    const [salidas] = await pool.query(
      'SELECT COUNT(*) as count FROM salidas WHERE producto_id = ?',
      [id]
    );
    // Si el conteo de salidas es mayor a 0, significa que hay registros de salidas para ese producto, por lo que no se permite eliminarlo.
    if (salidas[0].count > 0) {
      // Si hay salidas asociadas, se bloquea la eliminación y se responde con un error 400 (Bad Request) 
      // indicando que no se puede eliminar el producto debido a las salidas registradas.
      return res.status(400).json({ 
        // Si hay salidas asociadas, se bloquea la eliminación y se responde con un error 400 (Bad Request)
        //  indicando que no se puede eliminar el producto debido a las salidas registradas.
        success: false, 
        error: 'No se puede eliminar el producto porque tiene salidas registradas' 
      });
    }
    
    // Eliminar entradas asociadas
    // Si no hay salidas asociadas, se procede a eliminar las entradas relacionadas con ese producto para mantener la integridad de los datos.
    await pool.query('DELETE FROM entradas WHERE producto_id = ?', [id]);
    
    // Eliminar producto
    // Finalmente, se elimina el producto en sí. Si el producto no existe, se responde con un error 404 (Not Found).
    const [result] = await pool.query('DELETE FROM productos WHERE id = ?', [id]);
    // Si el número de filas afectadas es 0, significa que no se encontró el producto con ese ID, por lo que se responde con un error 404.
    if (result.affectedRows === 0) {
      // Si no se encontró el producto con ese ID, se responde con un error 404 (Not Found) indicando que el producto no fue encontrado.
      return res.status(404).json({ success: false, error: 'Producto no encontrado' });
    }
    // Si todo sale bien, se envía una respuesta JSON indicando que el producto fue eliminado correctamente.
    res.json({ success: true, message: 'Producto eliminado correctamente' });
  } catch (error) {
    // Si ocurre un error en cualquier parte del proceso (conexión a la base de datos, consulta SQL)
    //  el bloque catch captura el error y envía una respuesta con código 500 (Error interno del servidor) 
    // junto con el mensaje de error para facilitar la depuración.
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// API USUARIOS (Gestión de usuarios)
// ============================================

// GET - Listar usuarios (Solo Super Admin)
app.get('/api/usuarios', verificarRol(['super admin']), async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, rol, nombre_de_usuario FROM usuarios ORDER BY id ASC');
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST - Crear usuario (Solo Super Admin)
app.post('/api/usuarios', verificarRol(['super admin']), async (req, res) => {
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

    // Generar ID manual (MAX + 1) para asegurar compatibilidad si no hay AUTO_INCREMENT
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

// DELETE - Eliminar usuario (Solo Super Admin)
app.delete('/api/usuarios/:id', verificarRol(['super admin']), async (req, res) => {
  try {
    const { id } = req.params;
    
    // Evitar que se elimine a sí mismo (opcional, pero recomendado)
    // Nota: Esto requeriría enviar el ID del usuario logueado en los headers, 
    // por ahora confiamos en el criterio del Super Admin.

    await pool.query('DELETE FROM usuarios WHERE id = ?', [id]);
    res.json({ success: true, message: 'Usuario eliminado correctamente' });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// API REPORTE - Top de Ventas
// ============================================

// GET - Obtener top de productos más vendidos
// SEGURIDAD: Solo Admin y Super Admin pueden ver reportes
app.get('/api/reporte/top-ventas', verificarRol(['admin', 'super admin']), async (req, res) => {
  try {
    // Consulta para obtener el top de productos más vendidos
    // Se filtra solo por motivo 'venta' y agrupa por producto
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

// ============================================
// INICIALIZAR BASE DE DATOS
// NO FUNCIONA Y NO SE POR QUE      
// ============================================
/*
app.get('/api/init-db', async (req, res) => {
  try {
    // Crear base de datos si no existe con charset utf8mb4
    await pool.query('CREATE DATABASE IF NOT EXISTS control_facil CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    await pool.query('USE control_facil');
    
    // Crear tablas
    await pool.query(`
      CREATE TABLE IF NOT EXISTS productos (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nombre VARCHAR(200) NOT NULL,
        stock INT DEFAULT 0,
        unidad VARCHAR(50) DEFAULT 'unidades',
        fecha_vencimiento DATE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    
    // Crear tabla lotes con restricción UNIQUE para evitar duplicados de lote por producto
    await pool.query(`
      CREATE TABLE IF NOT EXISTS lotes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        producto_id INT NOT NULL,
        numero_lote VARCHAR(100) NOT NULL,
        proveedor VARCHAR(200),
        fecha_vencimiento DATE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY unique_producto_lote (producto_id, numero_lote),
        FOREIGN KEY (producto_id) REFERENCES productos(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    
    // Crear tabla entradas relacionada con lotes
    await pool.query(`
      CREATE TABLE IF NOT EXISTS entradas (
        id INT AUTO_INCREMENT PRIMARY KEY,
        producto_id INT NOT NULL,
        lote_id INT NOT NULL,
        cantidad INT NOT NULL,
        unidad VARCHAR(50),
        fecha DATE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (producto_id) REFERENCES productos(id) ON DELETE CASCADE,
        FOREIGN KEY (lote_id) REFERENCES lotes(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    
    // Crear tabla salidas
    await pool.query(`
      CREATE TABLE IF NOT EXISTS salidas (
        id INT AUTO_INCREMENT PRIMARY KEY,
        producto_id INT NOT NULL,
        cantidad INT NOT NULL,
        motivo VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (producto_id) REFERENCES productos(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    
    // Crear tabla de usuarios
    await pool.query(`
      CREATE TABLE IF NOT EXISTS usuarios (
        id INT PRIMARY KEY,
        rol VARCHAR(50) NOT NULL,
        nombre_de_usuario VARCHAR(100) NOT NULL UNIQUE,
        clave VARCHAR(255) NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    
    // Insertar usuarios por defecto
    await pool.query(`
      INSERT IGNORE INTO usuarios (id, rol, nombre_de_usuario, clave) VALUES
      (1, 'super admin', 'cantina', 'super1234'),
      (2, 'admin', 'kripineitor', 'kripi1234'),
      (3, 'us', 'pepe', 'pepe1234')
    `);
    
    res.json({ success: true, message: 'Base de datos relacional inicializada correctamente' });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Endpoint para agregar columna lote_id a salidas si no existe
app.get('/api/migrate-lote-id', async (req, res) => {
  try {
    // Verificar si la columna existe
    const [columns] = await pool.query(
      "SHOW COLUMNS FROM salidas LIKE 'lote_id'"
    );
    
    if (columns.length === 0) {
      // Agregar la columna
      await pool.query(
        "ALTER TABLE salidas ADD COLUMN lote_id INT NULL AFTER producto_id"
      );
      res.json({ success: true, message: 'Columna lote_id agregada correctamente' });
    } else {
      res.json({ success: true, message: 'La columna lote_id ya existe' });
    }
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});
*/
// ============================================
// SERVIDOR
// ============================================

app.listen(PORT, () => {
  console.log(`🚀 Servidor ejecutándose en http://localhost:${PORT}`);
  console.log(`📦 Base de datos: ${dbConfig.host}:${dbConfig.port}/${dbConfig.database}`);
});

