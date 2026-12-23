const test = require('node:test');
const assert = require('node:assert/strict');
const { planFifoDeduction } = require('../src/server/services/inventory-logic');

test('planFifoDeduction consumes earliest-expiring batches first', () => {
  const batches = [
    { id: 10, stock: 8, fecha_vencimiento: '2026-06-01' },
    { id: 11, stock: 5, fecha_vencimiento: '2026-03-15' },
    { id: 12, stock: 10, fecha_vencimiento: '2026-04-20' }
  ];

  const plan = planFifoDeduction(batches, 12);
  assert.deepEqual(plan, [
    { loteId: 11, deducted: 5, remainingStock: 0, shouldDelete: true },
    { loteId: 12, deducted: 7, remainingStock: 3, shouldDelete: false }
  ]);
});

test('planFifoDeduction throws when requested quantity exceeds total stock', () => {
  const batches = [{ id: 1, stock: 4, fecha_vencimiento: '2026-05-01' }];
  assert.throws(() => planFifoDeduction(batches, 5), /Stock insuficiente/);
});

test('planFifoDeduction rejects non-positive quantities', () => {
  assert.throws(() => planFifoDeduction([], 0), /mayor a cero/);
});
