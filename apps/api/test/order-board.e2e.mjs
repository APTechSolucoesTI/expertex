import assert from 'node:assert/strict';

const base = process.env.BOARD_TEST_API_URL ?? 'http://127.0.0.1:3001/api/v1';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname))
  throw new Error(
    'These tests create data and require a local isolated database.',
  );
let cookie = '';
async function request(path, method = 'GET', body, expected = 200) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { 'content-type': 'application/json', cookie },
    body: body ? JSON.stringify(body) : undefined,
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length)
    cookie = cookies.map((value) => value.split(';')[0]).join('; ');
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
const suffix = Date.now();
const customer = await request(
  '/customers',
  'POST',
  { name: `Cliente Kanban ${suffix}` },
  201,
);
const product = await request(
  '/products',
  'POST',
  { description: `Cortina Kanban ${suffix}`, category: 'CURTAIN', unit: 'UN' },
  201,
);
const party = await request(
  '/third-parties',
  'POST',
  { name: `Oficina Kanban ${suffix}` },
  201,
);
const create = (number, outsourced = false) =>
  request(
    '/orders',
    'POST',
    {
      number,
      customerId: customer.id,
      releaseDate: '2026-10-01',
      dueDate: '2026-10-15',
      items: [1, 2].map(() => ({
        productId: product.id,
        quantity: 10,
        unitValue: 5,
        outsourced,
        ...(outsourced ? { thirdPartyId: party.id } : {}),
        materials: [],
      })),
    },
    201,
  );
const internal = await create(`INTERNA-${suffix}`);
for (const item of internal.items) {
  await request(`/orders/items/${item.id}/status`, 'PATCH', {
    status: 'IN_PRODUCTION',
  });
  await request(`/orders/items/${item.id}/status`, 'PATCH', {
    status: 'COMPLETED',
  });
}
await request(
  `/orders/items/${internal.items[0].id}/billing`,
  'POST',
  { quantity: 4 },
  201,
);
let detail = await request(`/orders/${internal.id}`);
assert.equal(detail.items[0].boardStage, 'COMPLETED');
let filtered = await request(
  `/orders?view=production&status=COMPLETED&search=INTERNA-${suffix}`,
);
assert.equal(filtered.total, 1);
await request(
  `/orders/items/${internal.items[0].id}/billing`,
  'POST',
  { quantity: 6 },
  201,
);
await request(
  `/orders/items/${internal.items[1].id}/billing`,
  'POST',
  { quantity: 10 },
  201,
);
detail = await request(`/orders/${internal.id}`);
assert.equal(detail.boardStage, 'BILLED');
assert.equal(
  (
    await request(
      `/orders?view=production&status=COMPLETED&search=INTERNA-${suffix}`,
    )
  ).total,
  0,
);
assert.equal(
  (
    await request(
      `/orders?view=production&status=BILLED&search=INTERNA-${suffix}`,
    )
  ).total,
  1,
);
const outsourced = await create(`TERCEIRO-${suffix}`);
await request(
  `/orders/${outsourced.id}/outsource`,
  'POST',
  { thirdPartyId: party.id },
  201,
);
detail = await request(`/orders/${outsourced.id}`);
assert.ok(
  detail.items.every(
    (item) =>
      item.outsourced &&
      item.status === 'OUTSOURCED' &&
      item.outsourcing.sentAt,
  ),
);
assert.equal(
  (await request(`/orders?view=production&search=TERCEIRO-${suffix}`)).total,
  0,
);
assert.equal(
  (await request(`/orders?view=third-parties&search=TERCEIRO-${suffix}`)).total,
  1,
);
assert.equal(
  (
    await request(
      `/orders?view=calendar&search=TERCEIRO-${suffix}&from=2026-10-15&to=2026-10-15`,
    )
  ).total,
  1,
);
await request(`/orders/${outsourced.id}/receive`, 'POST', {}, 201);
detail = await request(`/orders/${outsourced.id}`);
assert.equal(detail.outsourcingStage, 'RECEIVED');
assert.ok(
  detail.items.every((item) => item.outsourced && item.outsourcing.returnedAt),
);
assert.equal(
  (await request(`/orders?view=production&search=TERCEIRO-${suffix}`)).total,
  0,
);
for (const item of outsourced.items)
  await request(
    `/orders/items/${item.id}/billing`,
    'POST',
    { quantity: 10 },
    201,
  );
assert.equal(
  (await request(`/orders/${outsourced.id}`)).outsourcingStage,
  'BILLED',
);
const direct = await create(`SEM-RETORNO-${suffix}`, true);
assert.equal(direct.outsourcingStage, 'CUTTING');
assert.ok(direct.items.every((item) => item.outsourcing.sentAt === null));
await request(`/orders/${direct.id}/receive`, 'POST', {}, 400);
await request(`/orders/${direct.id}/material-hold`, 'PATCH', {
  reason: 'Falta tecido para corte',
});
await request(
  `/orders/${direct.id}/outsourcing-stage`,
  'POST',
  { stage: 'SENT' },
  400,
);
await request(`/orders/${direct.id}/material-hold`, 'PATCH', { reason: null });
await request(
  `/orders/${direct.id}/outsourcing-stage`,
  'POST',
  { stage: 'SENT' },
  201,
);
detail = await request(`/orders/${direct.id}`);
assert.equal(detail.outsourcingStage, 'SENT');
assert.ok(detail.items.every((item) => item.outsourcing.sentAt));
await request(
  `/orders/${direct.id}/outsourcing-stage`,
  'POST',
  { stage: 'CUTTING' },
  201,
);
assert.equal(
  (await request(`/orders/${direct.id}`)).outsourcingStage,
  'CUTTING',
);
await request(
  `/orders/${direct.id}/outsourcing-stage`,
  'POST',
  { stage: 'SENT' },
  201,
);
await request(
  `/orders/${internal.id}/outsourcing-stage`,
  'POST',
  { stage: 'CUTTING' },
  400,
);
for (const item of direct.items)
  await request(
    `/orders/items/${item.id}/billing`,
    'POST',
    { quantity: 10 },
    201,
  );
detail = await request(`/orders/${direct.id}`);
assert.equal(detail.outsourcingStage, 'BILLED');
assert.ok(detail.items.every((item) => item.outsourcing.returnedAt === null));
assert.ok(detail.items.every((item) => item.boardStage === 'BILLED'));
const simultaneous = await create(`CONCORRENTE-${suffix}`);
const attempts = await Promise.all(
  [1, 2].map(() =>
    fetch(`${base}/orders/items/${simultaneous.items[0].id}/billing`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ quantity: 10 }),
    }),
  ),
);
assert.deepEqual(
  attempts.map((response) => response.status).sort(),
  [201, 400],
);
detail = await request(`/orders/${simultaneous.id}`);
assert.equal(detail.items[0].billedQuantity, 10);
assert.equal(detail.items[0].billingEntries.length, 1);
const canceled = await create(`CANCELADA-${suffix}`, true);
await request(`/orders/${canceled.id}/cancel`, 'POST', {}, 201);
for (const view of ['production', 'third-parties', 'calendar'])
  assert.equal(
    (await request(`/orders?view=${view}&search=CANCELADA-${suffix}`)).total,
    0,
  );
assert.equal(
  (await request(`/orders?view=canceled&search=CANCELADA-${suffix}`)).total,
  1,
);
await request(
  `/orders/items/${canceled.items[0].id}/billing`,
  'POST',
  { quantity: 1 },
  400,
);
await request(`/orders/${canceled.id}/receive`, 'POST', {}, 400);
await request(
  `/orders/${canceled.id}/outsource`,
  'POST',
  { thirdPartyId: party.id },
  400,
);
const roles = await request('/roles');
const productionRole = roles.find((role) => role.name === 'Produção');
assert.ok(productionRole);
const viewerEmail = `kanban-${suffix}@qa.local`;
await request(
  '/users',
  'POST',
  {
    name: 'Operador de teste',
    email: viewerEmail,
    password: 'KanbanQA!2026',
    roleIds: [productionRole.id],
  },
  201,
);
await request(
  '/auth/login',
  'POST',
  { email: viewerEmail, password: 'KanbanQA!2026' },
  201,
);
const privateDetail = await request(`/orders/${internal.id}`);
assert.equal(privateDetail.totalValue, null);
assert.equal(privateDetail.items[0].billedQuantity, null);
assert.equal(privateDetail.items[0].boardStage, 'BILLED');
await request(
  `/orders/items/${internal.items[0].id}/billing`,
  'POST',
  { quantity: 1 },
  403,
);
await request(`/orders/${direct.id}/receive`, 'POST', {}, 403);
await request(
  `/orders/${direct.id}/outsourcing-stage`,
  'POST',
  { stage: 'CUTTING' },
  403,
);
cookie = adminCookie;
console.log(
  JSON.stringify({
    status: 'passed',
    checks: [
      'partial and full billing',
      'server stage filters',
      'whole order outsourcing',
      'cutting, sending, material pause and stage permissions',
      'calendar retention',
      'received persistence',
      'billing without return',
      'cancellation isolation',
      'canceled billing rejected',
      'RBAC and financial privacy',
    ],
    fixtures: {
      internal: internal.id,
      outsourced: outsourced.id,
      direct: direct.id,
      canceled: canceled.id,
    },
  }),
);
