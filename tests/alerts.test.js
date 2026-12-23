const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyExpiryBatches, classifyLowStock } = require('../src/server/services/inventory-logic');

test('classifyExpiryBatches separates expired, upcoming, and valid batches', () => {
  const ref = new Date('2026-03-01T00:00:00Z');
  const batches = [
    { id: 1, stock: 5, fecha_vencimiento: '2026-02-15' },
    { id: 2, stock: 3, fecha_vencimiento: '2026-03-20' },
    { id: 3, stock: 10, fecha_vencimiento: '2026-06-01' },
    { id: 4, stock: 0, fecha_vencimiento: '2026-02-01' }
  ];

  const result = classifyExpiryBatches(batches, ref, 30);
  assert.equal(result.vencidos.length, 1);
  assert.equal(result.vencidos[0].id, 1);
  assert.equal(result.proximos.length, 1);
  assert.equal(result.proximos[0].id, 2);
  assert.equal(result.vigentes.length, 1);
  assert.equal(result.vigentes[0].id, 3);
});

test('classifyLowStock returns active products below threshold', () => {
  const products = [
    { id: 1, nombre: 'Harina', stock: 4 },
    { id: 2, nombre: 'Arroz', stock: 12 },
    { id: 3, nombre: 'Azucar', stock: 0 }
  ];

  const low = classifyLowStock(products, 10);
  assert.deepEqual(low.map((p) => p.id), [1]);
});
