import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
const base = process.env.ORDER_TOTAL_TEST_URL ?? 'http://localhost:3001/api/v1';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname))
  throw new Error('Order total tests require an isolated local API.');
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
for (let attempt = 0; attempt < 30; attempt++) {
  try {
    if ((await fetch(base + '/health')).ok) break;
  } catch {}
  await new Promise((resolve) => setTimeout(resolve, 500));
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
const adminCookie = cookie;
const stamp = Date.now();
const customer = await request(
  '/customers',
  'POST',
  { name: `Valores OP ${stamp}` },
  201,
);
const products = (await request('/products?pageSize=30')).items;
assert.ok(products.length >= 2);
const create = (number, quantities, pricing = {}, customerId = customer.id) =>
  request(
    '/orders',
    'POST',
    {
      number: `${number}-${stamp}`,
      customerId,
      releaseDate: '2026-10-27',
      dueDate: '2026-11-05',
      items: quantities.map((quantity, index) => ({
        productId: products[index % products.length].id,
        quantity,
        unitValue: 0,
        outsourced: false,
        materials: [],
      })),
      ...pricing,
    },
    201,
  );
const detail = (id) => request('/orders/' + id);
const overview = () =>
  request(
    `/dashboard/overview?from=2026-10-27&to=2026-11-10&customerId=${customer.id}`,
  );
const fixed = await create('TOTAL-FIXO', [2, 3], {
  totalValue: 1234.56,
  distributeTotal: false,
});
assert.equal(fixed.totalValue, 1234.56);
assert.equal(fixed.fixedTotal, 1234.56);
assert.equal(fixed.pricingMode, 'ORDER_TOTAL');
assert.ok(
  fixed.items.every((item) => item.unitValue === 0 && item.lineTotal === null),
);
assert.equal((await detail(fixed.id)).totalValue, 1234.56);
assert.equal(
  (await request(`/orders?search=${fixed.number}`)).items[0].totalValue,
  1234.56,
);
let dashboard = await overview();
assert.equal(dashboard.cards.productionValue, 1234.56);
assert.equal(dashboard.cards.unallocatedValue, 1234.56);
assert.ok(dashboard.topProducts.every((product) => product.value === 0));
assert.equal(dashboard.topCustomers[0].value, 1234.56);
const drill = await request(
  `/dashboard/drilldown?metric=all&from=2026-10-27&to=2026-11-10&customers=${customer.id}`,
);
assert.equal(drill.summary.value, 1234.56);
assert.ok(
  drill.items.every(
    (item) =>
      item.valueScope === 'ORDER_TOTAL' &&
      item.totalValue === 0 &&
      item.orderTotalValue === 1234.56,
  ),
);
await request(
  `/orders/items/${fixed.items[0].id}/financial`,
  'PATCH',
  { unitValue: 100 },
  400,
);
await request(
  `/orders/items/${fixed.items[0].id}/billing`,
  'POST',
  { quantity: 1 },
  201,
);
dashboard = await overview();
assert.equal(dashboard.cards.billedValue, 246.91);
assert.equal(dashboard.cards.productionValue, 1234.56);
const distributed = await create('TOTAL-RATEADO', [1.5, 0.5], {
  totalValue: 100.01,
  distributeTotal: true,
});
assert.equal(distributed.totalValue, 100.01);
assert.equal(distributed.fixedTotal, null);
assert.equal(distributed.pricingMode, 'ITEMS');
assert.deepEqual(
  distributed.items.map((item) => item.lineTotal).sort((a, b) => a - b),
  [25, 75.01],
);
dashboard = await overview();
assert.ok(Math.abs(dashboard.cards.productionValue - 1334.57) < 0.0001);
assert.ok(
  Math.abs(
    dashboard.topProducts.reduce((sum, product) => sum + product.value, 0) -
      100.01,
  ) < 0.0001,
);
const thirds = await create('CENTAVOS', [1, 1, 1], {
  totalValue: 1,
  distributeTotal: true,
});
assert.equal(thirds.totalValue, 1);
assert.deepEqual(
  thirds.items.map((item) => item.lineTotal).sort((a, b) => a - b),
  [0.33, 0.33, 0.34],
);
const single = await create('UNITARIO-ARREDONDADO', [3], {
  totalValue: 1,
  distributeTotal: true,
});
assert.equal(single.items[0].unitValue, 0.33);
assert.equal(single.items[0].lineTotal, 1);
assert.equal(single.totalValue, 1);
for (const distributeTotal of [true, false]) {
  const zero = await create('ZERO-' + distributeTotal, [1], {
    totalValue: 0,
    distributeTotal,
  });
  assert.equal(zero.totalValue, 0);
  assert.equal(zero.pricingMode, distributeTotal ? 'ITEMS' : 'ORDER_TOTAL');
}
const legacy = await create('LEGADO', [3], {
  items: [
    {
      productId: products[0].id,
      quantity: 3,
      unitValue: 12.34,
      outsourced: false,
      materials: [],
    },
  ],
});
assert.equal(legacy.totalValue, 37.02);
assert.equal(legacy.fixedTotal, null);
assert.equal(legacy.items[0].lineTotal, null);
for (const data of [
  { totalValue: -1 },
  { totalValue: 1.001 },
  { distributeTotal: true },
  {
    totalValue: 10,
    items: [{ productId: products[0].id, quantity: 1, unitValue: 5 }],
  },
])
  await request(
    '/orders',
    'POST',
    {
      number: 'INVALIDO-' + stamp,
      customerId: customer.id,
      releaseDate: '2026-10-27',
      dueDate: '2026-11-05',
      items: [{ productId: products[0].id, quantity: 1 }],
      ...data,
    },
    400,
  );
await request(`/orders/items/${single.items[0].id}/financial`, 'PATCH', {
  unitValue: 1.5,
});
assert.equal((await detail(single.id)).items[0].lineTotal, null);
assert.equal((await detail(single.id)).totalValue, 4.5);
const editing = await create('EDITAVEL', [2, 3], {
  totalValue: 50,
  distributeTotal: false,
});
const edit = {
  number: editing.number,
  customerId: customer.id,
  releaseDate: '2026-10-27',
  dueDate: '2026-11-05',
  notes: 'Quantidade ajustada',
  expectedUpdatedAt: editing.updatedAt,
  items: editing.items.map((item) => ({
    id: item.id,
    productId: item.product.id,
    quantity: item.quantity + 1,
    dueDate: item.dueDate.slice(0, 10),
    notes: '',
    materials: [],
  })),
};
await request(`/orders/${editing.id}`, 'PATCH', edit);
assert.equal((await detail(editing.id)).totalValue, 50);
const roles = await request('/roles');
const role = roles.find((role) => role.name === 'Produção');
assert.ok(role);
const email = `valores-op-${stamp}@qa.local`;
const password = 'ValoresOP!2026';
await request(
  '/users',
  'POST',
  { name: 'Operador valores QA', email, password, roleIds: [role.id] },
  201,
);
await request('/auth/login', 'POST', { email, password }, 201);
const hidden = await detail(distributed.id);
assert.equal(hidden.totalValue, null);
assert.equal(hidden.fixedTotal, null);
assert.ok(
  hidden.items.every(
    (item) => item.lineTotal === null && item.unitValue === null,
  ),
);
const hiddenFixed = await detail(fixed.id);
assert.equal(hiddenFixed.fixedTotal, null);
assert.equal(hiddenFixed.totalValue, null);
for (const totalValue of [0, 10])
  await request(
    '/orders',
    'POST',
    {
      number: 'SEM-PERMISSAO-' + stamp,
      customerId: customer.id,
      releaseDate: '2026-10-27',
      dueDate: '2026-11-05',
      totalValue,
      items: [{ productId: products[0].id, quantity: 1 }],
    },
    403,
  );
const operational = await create('SEM-VALOR', [1]);
assert.equal(operational.financialAccess, false);
assert.equal(operational.totalValue, null);
cookie = adminCookie;
assert.equal((await detail(operational.id)).totalValue, 0);
const permissions = await request('/permissions');
const customRole = await request(
  '/roles',
  'POST',
  {
    name: `Operação sem financeiro ${stamp}`,
    permissionIds: permissions
      .filter((permission) =>
        [
          'orders:view',
          'orders:change_production',
          'dashboard:view',
          'reports:view',
          'reports:export',
        ].includes(permission.key),
      )
      .map((permission) => permission.id),
  },
  201,
);
const customEmail = `operacao-total-${stamp}@qa.local`;
await request(
  '/users',
  'POST',
  {
    name: 'Operação sem financeiro',
    email: customEmail,
    password,
    roleIds: [customRole.id],
  },
  201,
);
await request('/auth/login', 'POST', { email: customEmail, password }, 201);
const moved = await request(
  `/orders/items/${thirds.items[0].id}/status`,
  'PATCH',
  { status: 'IN_PRODUCTION' },
);
assert.equal(Object.hasOwn(moved, 'lineTotal'), false);
assert.equal(Object.hasOwn(moved, 'unitValue'), false);
const privateDashboard = await overview();
assert.equal(privateDashboard.financialAccess, false);
assert.equal(privateDashboard.cards.productionValue, 0);
assert.ok(privateDashboard.cards.quantity > 0);
const privateRows = await request(
  `/dashboard/drilldown?metric=all&from=2026-10-27&to=2026-11-10&customers=${customer.id}`,
);
assert.ok(
  privateRows.items.every(
    (item) => item.orderTotalValue === null && item.referenceValue === 0,
  ),
);
cookie = adminCookie;
const unitEditing = await create('UNITARIO-EDITAVEL', [1], {
  totalValue: 100,
  distributeTotal: true,
});
await request(`/orders/${unitEditing.id}`, 'PATCH', {
  number: unitEditing.number,
  customerId: customer.id,
  releaseDate: '2026-10-27',
  dueDate: '2026-11-05',
  notes: '',
  expectedUpdatedAt: unitEditing.updatedAt,
  items: unitEditing.items.map((item) => ({
    id: item.id,
    productId: item.product.id,
    quantity: 2,
    dueDate: item.dueDate.slice(0, 10),
    notes: '',
    materials: [],
  })),
});
const unitUpdated = await detail(unitEditing.id);
assert.equal(unitUpdated.totalValue, 100);
assert.equal(unitUpdated.items[0].unitValue, 50);
if (process.env.ORDER_TOTAL_TEST_FIXTURE_FILE)
  writeFileSync(
    process.env.ORDER_TOTAL_TEST_FIXTURE_FILE,
    JSON.stringify({
      customer,
      products: products.slice(0, 3),
      fixed,
      distributed,
      viewer: { email, password },
    }),
  );
console.log(
  JSON.stringify({
    status: 'passed',
    checks: [
      'fixed and distributed total persistence',
      'exact cents and fractional quantities',
      'zero and legacy compatibility',
      'dashboard global/customer/product attribution',
      'partial billing values',
      'operational edits preserve totals',
      'invalid payload validation',
      'financial permissions and no private field leaks',
    ],
  }),
);
