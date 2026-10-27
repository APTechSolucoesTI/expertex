import assert from 'node:assert/strict';
const base = process.env.ORDER_TOTAL_TEST_URL ?? 'http://localhost:3001/api/v1';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname))
  throw new Error('Use an isolated local API.');
let cookie = '';
async function request(path, method = 'GET', body, expected = 200) {
  const response = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', cookie },
    body: body ? JSON.stringify(body) : undefined,
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length) cookie = cookies.map((c) => c.split(';')[0]).join('; ');
  const value = await response.json();
  assert.equal(
    response.status,
    expected,
    `${method} ${path}: ${JSON.stringify(value)}`,
  );
  return value;
}
await request(
  '/auth/login',
  'POST',
  {
    email: 'admin@expertex.local',
    password: process.env.ORDER_TOTAL_TEST_PASSWORD ?? 'ExpertexQA!2026',
  },
  201,
);
const customers = await request('/customers?pageSize=30');
const products = await request('/products?pageSize=30');
const stamp = Date.now();
const baseOrder = {
  number: 'PRECOS-' + stamp,
  customerId: customers.items[0].id,
  releaseDate: '2026-10-27',
  dueDate: '2026-11-05',
  items: [
    {
      productId: products.items[0].id,
      quantity: 3,
      unitValue: 0,
      lineTotal: 75.01,
    },
    {
      productId: products.items[1].id,
      quantity: 1,
      unitValue: 0,
      lineTotal: 25,
    },
  ],
};
const order = await request(
  '/orders',
  'POST',
  { ...baseOrder, totalValue: 100.01 },
  201,
);
assert.equal(order.totalValue, 100.01);
assert.equal(order.fixedTotal, null);
assert.equal(order.pricingMode, 'ITEMS');
assert.deepEqual(
  order.items.map((item) => item.lineTotal).sort((a, b) => a - b),
  [25, 75.01],
);
assert.equal((await request('/orders/' + order.id)).totalValue, 100.01);
await request(
  '/orders',
  'POST',
  { ...baseOrder, number: 'DIVERGENTE-' + stamp, totalValue: 100 },
  400,
);
await request(
  '/orders',
  'POST',
  {
    ...baseOrder,
    number: 'FALTANTE-' + stamp,
    totalValue: 100.01,
    items: [
      baseOrder.items[0],
      { productId: products.items[1].id, quantity: 1 },
    ],
  },
  400,
);
await request(
  '/orders',
  'POST',
  {
    ...baseOrder,
    number: 'NEGATIVO-' + stamp,
    items: [{ ...baseOrder.items[0], lineTotal: -1 }],
  },
  400,
);
const manual = await request(
  '/orders',
  'POST',
  {
    ...baseOrder,
    number: 'MANUAL-' + stamp,
    totalValue: 110.01,
    items: [{ ...baseOrder.items[0], lineTotal: 85.01 }, baseOrder.items[1]],
  },
  201,
);
assert.equal(manual.totalValue, 110.01);
const legacyTotal = await request(
  '/orders',
  'POST',
  {
    ...baseOrder,
    number: 'ATALHO-' + stamp,
    totalValue: 1,
    distributeTotal: false,
    items: [{ productId: products.items[0].id, quantity: 3, unitValue: 0 }],
  },
  201,
);
assert.equal(legacyTotal.fixedTotal, null);
assert.equal(legacyTotal.items[0].lineTotal, 1);
assert.equal(legacyTotal.totalValue, 1);
const roles = await request('/roles');
const role = roles.find((role) => role.name === 'Produção');
const email = `precos-${stamp}@qa.local`;
await request(
  '/users',
  'POST',
  {
    name: 'Operador QA preços',
    email,
    password: 'PrecosQA!2026',
    roleIds: [role.id],
  },
  201,
);
await request('/auth/login', 'POST', { email, password: 'PrecosQA!2026' }, 201);
await request('/orders', 'POST', baseOrder, 403);
const hidden = await request('/orders/' + order.id);
assert.equal(hidden.totalValue, null);
assert.ok(hidden.items.every((item) => item.lineTotal === null));
console.log(
  JSON.stringify({
    status: 'passed',
    checks: [
      'manual item amounts and exact total',
      'server rejects mismatched totals and missing/invalid values',
      'persistence',
      'total shortcut always creates item prices',
      'financial permissions',
    ],
  }),
);
