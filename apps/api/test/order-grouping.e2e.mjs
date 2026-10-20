import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
const base = process.env.BOARD_TEST_URL ?? 'http://localhost:3001/api/v1';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname))
  throw new Error('Use an isolated local API for order grouping tests.');
let cookie = '';
async function request(path, method = 'GET', body, expected = 200) {
  const response = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', cookie },
    body: body ? JSON.stringify(body) : undefined,
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length) cookie = cookies.map((c) => c.split(';')[0]).join('; ');
  const result = await response.json();
  assert.equal(
    response.status,
    expected,
    `${method} ${path}: ${JSON.stringify(result)}`,
  );
  return result;
}
await request(
  '/auth/login',
  'POST',
  {
    email: 'admin@expertex.local',
    password: process.env.BOARD_TEST_PASSWORD ?? 'ExpertexQA!2026',
  },
  201,
);
const adminCookie = cookie;
const stamp = Date.now();
const customer = await request(
  '/customers',
  'POST',
  { name: `Cliente pedido agrupado ${stamp}` },
  201,
);
const products = [];
for (const description of [
  'Cortina de linho',
  'Cortina blackout',
  'Cortina de voil',
])
  products.push(
    await request(
      '/products',
      'POST',
      {
        description: `${description} ${stamp}`,
        category: 'CURTAIN',
        unit: 'UN',
      },
      201,
    ),
  );
const body = {
  customerId: customer.id,
  releaseDate: '2026-10-20',
  dueDate: '2026-10-23',
  items: [2, 3.5, 4].map((quantity, index) => ({
    productId: products[index].id,
    quantity,
    unitValue: 10,
    outsourced: false,
    dueDate: ['2026-10-21', '2026-10-22', '2026-11-02'][index],
    materials: [],
  })),
};
const create = (number) => request('/orders', 'POST', { ...body, number }, 201);
const detail = (id) => request('/orders/' + id);
const fixture = await create(`AGRUPADO-${stamp}`);
assert.equal(fixture.totalQuantity, 9.5);
const mixed = await create(`ETAPAS-${stamp}`);
await request(`/orders/items/${mixed.items[0].id}/status`, 'PATCH', {
  status: 'IN_PRODUCTION',
});
assert.equal((await detail(mixed.id)).boardStage, 'RELEASED');
const byStage = (stage) =>
  request(
    `/orders?view=production&search=${mixed.number}&status=${stage}&pageSize=10`,
  );
assert.equal((await byStage('RELEASED')).total, 1);
assert.equal((await byStage('IN_PRODUCTION')).total, 0);
const started = (await detail(mixed.id)).items[0].productionStart;
await request(`/orders/${mixed.id}/status`, 'PATCH', {
  status: 'IN_PRODUCTION',
});
let state = await detail(mixed.id);
assert.ok(state.items.every((item) => item.status === 'IN_PRODUCTION'));
assert.equal(state.items[0].productionStart, started);
assert.equal((await byStage('IN_PRODUCTION')).items[0].items.length, 3);
await request(
  `/orders/${mixed.id}/status`,
  'PATCH',
  { status: 'RELEASED' },
  400,
);
assert.ok(
  (await detail(mixed.id)).items.every(
    (item) => item.status === 'IN_PRODUCTION',
  ),
);
await request(`/orders/${mixed.id}/status`, 'PATCH', { status: 'COMPLETED' });
assert.ok(
  (await detail(mixed.id)).items.every(
    (item) => item.status === 'COMPLETED' && item.productionEnd,
  ),
);
for (const [index, item] of mixed.items.entries()) {
  await request(
    `/orders/items/${item.id}/billing`,
    'POST',
    { quantity: item.quantity },
    201,
  );
  assert.equal(
    (await detail(mixed.id)).boardStage,
    index === 2 ? 'BILLED' : 'COMPLETED',
  );
}
assert.equal((await byStage('BILLED')).total, 1);
assert.equal((await byStage('COMPLETED')).total, 0);
const dates = await request(
  `/orders?view=calendar&search=${fixture.number}&from=2026-10-23&to=2026-10-23&pageSize=10`,
);
assert.equal(dates.total, 1);
assert.equal(dates.items[0].items.length, 3);
assert.equal(
  (
    await request(
      `/orders?view=calendar&search=${fixture.number}&from=2026-10-21&to=2026-10-21&pageSize=10`,
    )
  ).total,
  0,
);
const canceled = await create(`CANCELADO-PARCIAL-${stamp}`);
await request(`/orders/items/${canceled.items[0].id}/status`, 'PATCH', {
  status: 'CANCELED',
});
await request(`/orders/${canceled.id}/status`, 'PATCH', {
  status: 'IN_PRODUCTION',
});
assert.equal((await detail(canceled.id)).items[0].status, 'CANCELED');
const race = await create(`CONCORRENCIA-${stamp}`);
const results = await Promise.all(
  [1, 2].map(() =>
    fetch(`${base}/orders/${race.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', cookie },
      body: JSON.stringify({ status: 'IN_PRODUCTION' }),
    }),
  ),
);
assert.deepEqual(results.map((r) => r.status).sort(), [200, 400]);
assert.ok(
  (await detail(race.id)).items.every(
    (item) =>
      item.events.filter((event) => event.newStatus === 'IN_PRODUCTION')
        .length === 1,
  ),
);
const roles = await request('/roles');
const role = roles.find((r) => r.name === 'Produção');
assert.ok(role);
const email = `agrupado-${stamp}@qa.local`;
await request(
  '/users',
  'POST',
  {
    name: 'Operador QA agrupado',
    email,
    password: 'AgrupadoQA!2026',
    roleIds: [role.id],
  },
  201,
);
await request(
  '/auth/login',
  'POST',
  { email, password: 'AgrupadoQA!2026' },
  201,
);
const hidden = await detail(fixture.id);
assert.equal(hidden.totalValue, null);
assert.equal(hidden.totalQuantity, 9.5);
assert.ok(
  hidden.items.every((item) => item.unitValue === null && item.quantity > 0),
);
await request(
  `/orders/${fixture.id}/status`,
  'PATCH',
  { status: 'IN_PRODUCTION' },
  403,
);
cookie = adminCookie;
if (process.env.GROUPED_ORDER_FIXTURE_FILE)
  writeFileSync(
    process.env.GROUPED_ORDER_FIXTURE_FILE,
    JSON.stringify({
      order: fixture,
      products,
      viewer: { email, password: 'AgrupadoQA!2026' },
    }),
  );
console.log(
  JSON.stringify({
    status: 'passed',
    checks: [
      'whole-order transitions and events',
      'mixed stage filtering before pagination',
      'preserved advanced and canceled items',
      'billing requires every item',
      'calendar uses order due date and keeps all models',
      'concurrent movement applied once',
      'permissions and financial privacy',
    ],
  }),
);
