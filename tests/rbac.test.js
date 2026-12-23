const test = require('node:test');
const assert = require('node:assert/strict');
const { verificarRol } = require('../src/server/middleware/auth');

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

test('verificarRol allows permitted roles and invokes next()', () => {
  const middleware = verificarRol(['admin', 'super admin']);
  let called = false;
  const req = { headers: { 'user-rol': 'admin' } };
  const res = createMockRes();

  middleware(req, res, () => {
    called = true;
  });

  assert.equal(called, true);
  assert.equal(res.statusCode, 200);
});

test('verificarRol rejects missing or unauthorized role with 403', () => {
  const middleware = verificarRol(['super admin']);
  let called = false;
  const req = { headers: { 'user-rol': 'us' } };
  const res = createMockRes();

  middleware(req, res, () => {
    called = true;
  });

  assert.equal(called, false);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.success, false);
});
