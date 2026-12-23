const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('init-db.js defines all core relational tables and constraints', () => {
  const initDbPath = path.join(__dirname, '..', 'src', 'server', 'services', 'init-db.js');
  const sqlSource = fs.readFileSync(initDbPath, 'utf8');

  const requiredTables = ['productos', 'lotes', 'entradas', 'salidas', 'usuarios'];
  for (const table of requiredTables) {
    assert.match(
      sqlSource,
      new RegExp(`CREATE TABLE IF NOT EXISTS ${table}\\b`),
      `Missing table definition for ${table}`
    );
  }

  assert.match(sqlSource, /UNIQUE KEY unique_producto_lote \(producto_id, numero_lote\)/);
  assert.match(sqlSource, /FOREIGN KEY \(producto_id\) REFERENCES productos\(id\)/);
  assert.match(sqlSource, /FOREIGN KEY \(lote_id\) REFERENCES lotes\(id\)/);
});
