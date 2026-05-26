/**
 * ============================================
 * SERVICIO DE INICIALIZACIÓN DE BASE DE DATOS
 * Easy Stock Control
 * ============================================
 */

const { pool } = require('../config/database');

/**
 * Inicializa la base de datos creando las tablas necesarias
 */
async function initDatabase() {
  try {
    // Crear base de datos si no existe con charset utf8mb4
    await pool.query('CREATE DATABASE IF NOT EXISTS control_facil CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    await pool.query('USE control_facil');

    // Crear tabla productos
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

    // Crear tabla lotes con restricción UNIQUE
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

    return { success: true, message: 'Base de datos relacional inicializada correctamente' };
  } catch (error) {
    console.error('Error:', error);
    throw error;
  }
}

/**
 * Migra la columna lote_id a la tabla salidas si no existe
 */
async function migrateLoteId() {
  try {
    const [columns] = await pool.query("SHOW COLUMNS FROM salidas LIKE 'lote_id'");

    if (columns.length === 0) {
      await pool.query("ALTER TABLE salidas ADD COLUMN lote_id INT NULL AFTER producto_id");
      return { success: true, message: 'Columna lote_id agregada correctamente' };
    }

    return { success: true, message: 'La columna lote_id ya existe' };
  } catch (error) {
    console.error('Error:', error);
    throw error;
  }
}

/**
 * Endpoint para inicializar la base de datos desde la API
 */
async function initDbHandler(req, res) {
  try {
    const result = await initDatabase();
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
}

/**
 * Endpoint para migrar lote_id desde la API
 */
async function migrateLoteIdHandler(req, res) {
  try {
    const result = await migrateLoteId();
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
}

module.exports = {
  initDatabase,
  migrateLoteId,
  initDbHandler,
  migrateLoteIdHandler
};
