/**
 * ============================================
 * SERVIDOR PRINCIPAL - Easy Stock Control
 * Punto de entrada de la aplicación
 * ============================================
 */

require('dotenv').config();
const express = require('express');
const path = require('path');

// Importar configuración
const { dbConfig } = require('./config/database');

// Importar rutas
const entradasRoutes = require('./routes/entradas');
const salidasRoutes = require('./routes/salidas');
const lotesRoutes = require('./routes/lotes');
const productosRoutes = require('./routes/productos');
const usuariosRoutes = require('./routes/usuarios');
const vencimientosRoutes = require('./routes/vencimientos');
const reportesRoutes = require('./routes/reportes');
const authRoutes = require('./routes/auth');

// Importar servicios
const { initDbHandler, migrateLoteIdHandler } = require('./services/init-db');

// Crear aplicación Express
const app = express();
const PORT = process.env.PORT || 3000;

// ============================================
// MIDDLEWARE
// ============================================

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '../public')));

// ============================================
// RUTAS API
// ============================================

// Rutas de autenticación
app.use('/api/auth', authRoutes);

// Rutas de entradas
app.use('/api/entradas', entradasRoutes);

// Rutas de salidas
app.use('/api/salidas', salidasRoutes);

// Rutas de lotes
app.use('/api/lotes', lotesRoutes);

// Rutas de productos
app.use('/api/productos', productosRoutes);

// Rutas de usuarios
app.use('/api/usuarios', usuariosRoutes);

// Rutas de vencimientos
app.use('/api/vencimientos', vencimientosRoutes);

// Rutas de reportes
app.use('/api/reportes', reportesRoutes);

// Rutas de inicialización
app.get('/api/init-db', initDbHandler);
app.get('/api/migrate-lote-id', migrateLoteIdHandler);

// ============================================
// RUTAS DE FRONTEND
// ============================================

// Servir archivo principal
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// ============================================
// INICIAR SERVIDOR
// ============================================

app.listen(PORT, () => {
  console.log(`🚀 Servidor ejecutándose en http://localhost:${PORT}`);
  console.log(`📦 Base de datos: ${dbConfig.host}:${dbConfig.port}/${dbConfig.database}`);
});

module.exports = app;
