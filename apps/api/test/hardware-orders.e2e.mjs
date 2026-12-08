import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const base = process.env.TEST_API_URL;
if (!base || !['localhost', '127.0.0.1'].includes(new URL(base).hostname))
  throw new Error('Execute na API isolada de QA.');
let cookie = '';
async function api(path, method = 'GET', body, status) {
  const response = await fetch(base + path, {
    method,
    headers: { cookie, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.headers.getSetCookie().length)
    cookie = response.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ');
  const text = await response.text();
  if (status) assert.equal(response.status, status, text);
  else assert.ok(response.ok, text);
  return text ? JSON.parse(text) : null;
}
const orders = [];
const products = [];
let customer;
try {
  await api('/auth/login', 'POST', {
    email: process.env.TEST_EMAIL,
    password: process.env.TEST_PASSWORD,
  });
  const stamp = Date.now();
  customer = await api('/customers', 'POST', { name: `Ferragens QA ${stamp}` });
  const curtain = await api('/products', 'POST', {
    description: `Wave QA ${stamp}`,
    category: 'CURTAIN',
    unit: 'UN',
  });
  const rail = await api('/products', 'POST', {
    description: `Trilho suíço QA ${stamp}`,
    category: 'HARDWARE',
    unit: 'UN',
  });
  products.push(curtain, rail);
  const curtainKey = randomUUID();
  const create = async (name, items) => {
    const order = await api('/orders', 'POST', {
      number: `HW-${stamp}-${name}`,
      customerId: customer.id,
      releaseDate: '2026-12-01',
      dueDate: '2026-12-20',
      items,
    });
    orders.push(order.id);
    return order;
  };
  const mixed = await create('mixed', [
    {
      clientId: curtainKey,
      productId: curtain.id,
      quantity: 2,
      unitValue: 10,
      outsourced: false,
      materials: [],
    },
    {
      clientId: randomUUID(),
      parentClientId: curtainKey,
      productId: rail.id,
      quantity: 6.525,
      unitValue: 10,
      outsourced: false,
      materials: [],
      dueDate: '2026-12-18',
    },
  ]);
  const fabricItem = mixed.items.find((item) => item.product.id === curtain.id);
  const railItem = mixed.items.find((item) => item.product.id === rail.id);
  assert.equal(railItem.parentItemId, fabricItem.id);
  assert.equal(railItem.product.unit, 'M');
  assert.equal(railItem.quantity, 6.525);
  const query = `search=${mixed.number}&category=HARDWARE`;
  await api(`/orders/${mixed.id}/status`, 'PATCH', {
    status: 'IN_PRODUCTION',
    category: 'HARDWARE',
  });
  await api(`/orders/${mixed.id}/status`, 'PATCH', {
    status: 'COMPLETED',
    category: 'HARDWARE',
  });
  let saved = await api(`/orders/${mixed.id}`);
  assert.equal(
    saved.items.find((item) => item.id === fabricItem.id).status,
    'RELEASED',
  );
  assert.equal(
    saved.items.find((item) => item.id === railItem.id).status,
    'COMPLETED',
  );
  assert.equal(saved.completedAt, null);
  assert.equal(saved.boardStage, 'RELEASED');
  const scoped = await api(`/orders?view=production&${query}&status=COMPLETED`);
  assert.equal(scoped.total, 1);
  assert.equal(scoped.items[0].boardStage, 'COMPLETED');
  assert.equal(scoped.items[0].overallStatus, 'RELEASED');
  assert.equal(scoped.items[0].items.length, 1);
  assert.equal(scoped.items[0].totalQuantity, 6.525);
  assert.equal(
    (await api(`/orders?view=production&${query}&status=RELEASED`)).total,
    0,
  );
  const calendar = await api(
    `/orders?view=calendar&${query}&from=2026-12-18&to=2026-12-18`,
  );
  assert.equal(calendar.total, 1);
  assert.equal(calendar.items[0].dueDate.slice(0, 10), '2026-12-18');
  const all = await api(`/orders?view=production&search=${mixed.number}`);
  assert.equal(all.total, 1);
  assert.equal(all.items[0].items.length, 2);
  assert.equal(all.items[0].totalValue, 85.25);
  const dashboard = await api(
    `/dashboard/overview?from=2026-12-01&to=2026-12-31&categories=HARDWARE&customers=${customer.id}`,
  );
  assert.equal(dashboard.cards.quantity, 6.525);
  await api(`/orders/${mixed.id}/status`, 'PATCH', {
    status: 'IN_PRODUCTION',
    category: 'CURTAIN',
  });
  await api(`/orders/${mixed.id}/status`, 'PATCH', {
    status: 'COMPLETED',
    category: 'CURTAIN',
  });
  saved = await api(`/orders/${mixed.id}`);
  assert.ok(saved.completedAt);
  const newId = randomUUID();
  const edit = {
    number: saved.number,
    customerId: customer.id,
    releaseDate: '2026-12-01',
    dueDate: '2026-12-25',
    notes: '',
    expectedUpdatedAt: saved.updatedAt,
    items: saved.items.map((item) => ({
      id: item.id,
      productId: item.product.id,
      quantity: item.quantity,
      dueDate: item.dueDate.slice(0, 10),
      notes: item.notes ?? '',
      parentItemId: item.parentItemId,
      materials: [],
    })),
  };
  edit.items.push({
    id: newId,
    newHardware: true,
    parentItemId: fabricItem.id,
    productId: rail.id,
    quantity: 3.25,
    dueDate: '',
    notes: '',
    materials: [],
  });
  await api(`/orders/${saved.id}`, 'PATCH', edit);
  saved = await api(`/orders/${saved.id}`);
  assert.equal(saved.items.length, 3);
  assert.equal(saved.completedAt, null);
  assert.equal(saved.totalValue, 85.25);
  assert.equal(saved.items.find((item) => item.id === newId).unit, 'M');
  assert.equal(
    saved.items.find((item) => item.id === newId).dueDate.slice(0, 10),
    '2026-12-25',
  );
  assert.equal(
    saved.items.find((item) => item.id === railItem.id).status,
    'COMPLETED',
  );
  const standalone = await create('solo', [
    {
      productId: rail.id,
      quantity: 9.75,
      unitValue: 0,
      outsourced: false,
      materials: [],
    },
  ]);
  assert.equal(standalone.items[0].unit, 'M');
  assert.equal(standalone.items[0].parentItemId, null);
  await api(
    `/orders/${standalone.id}/status`,
    'PATCH',
    { status: 'IN_PRODUCTION', category: 'CURTAIN' },
    400,
  );
  await api(`/orders/${standalone.id}/material-hold`, 'PATCH', {
    reason: 'Falta trilho branco',
  });
  await api(
    `/orders/${standalone.id}/status`,
    'PATCH',
    { status: 'IN_PRODUCTION', category: 'HARDWARE' },
    400,
  );
  await api(`/orders/${standalone.id}/material-hold`, 'PATCH', {
    reason: null,
  });
  const party = (await api('/third-parties')).items[0];
  const external = await create('external', [
    {
      productId: curtain.id,
      quantity: 1,
      unitValue: 0,
      outsourced: true,
      thirdPartyId: party.id,
      materials: [],
    },
    {
      productId: rail.id,
      quantity: 4.5,
      unitValue: 0,
      outsourced: true,
      thirdPartyId: party.id,
      materials: [],
    },
  ]);
  await api(`/orders/${external.id}/outsourcing-stage`, 'POST', {
    stage: 'SENT',
    category: 'HARDWARE',
  });
  await api(`/orders/${external.id}/receive?category=HARDWARE`, 'POST');
  const received = await api(`/orders/${external.id}`);
  assert.equal(
    received.items.find((item) => item.product.id === curtain.id).status,
    'OUTSOURCED',
  );
  assert.equal(
    received.items.find((item) => item.product.id === rail.id).status,
    'COMPLETED',
  );
  assert.equal(received.completedAt, null);
  const externalNew = randomUUID();
  await api(`/orders/${external.id}`, 'PATCH', {
    number: received.number,
    customerId: customer.id,
    releaseDate: '2026-12-01',
    dueDate: '2026-12-20',
    notes: '',
    expectedUpdatedAt: received.updatedAt,
    items: [
      ...received.items.map((item) => ({
        id: item.id,
        productId: item.product.id,
        quantity: item.quantity,
        dueDate: item.dueDate.slice(0, 10),
        notes: '',
        materials: [],
      })),
      {
        id: externalNew,
        newHardware: true,
        productId: rail.id,
        quantity: 1.25,
        dueDate: '',
        notes: '',
        materials: [],
      },
    ],
  });
  await api(`/orders/${external.id}/outsourcing-stage`, 'POST', {
    stage: 'SENT',
    category: 'HARDWARE',
  });
  await api(`/orders/${external.id}/receive?category=HARDWARE`, 'POST');
  const extended = await api(`/orders/${external.id}`);
  assert.equal(
    extended.items.find((item) => item.id === externalNew).status,
    'COMPLETED',
  );
  assert.equal(
    extended.items.find((item) => item.product.id === curtain.id).status,
    'OUTSOURCED',
  );
  assert.equal(
    extended.items.find(
      (item) =>
        item.id === received.items.find((row) => row.product.id === rail.id).id,
    ).productionEnd,
    received.items.find((item) => item.product.id === rail.id).productionEnd,
  );
  const invalidParent = randomUUID();
  await api(
    '/orders',
    'POST',
    {
      number: 'INVALID',
      customerId: customer.id,
      releaseDate: '2026-12-01',
      dueDate: '2026-12-20',
      items: [
        {
          clientId: randomUUID(),
          parentClientId: invalidParent,
          productId: rail.id,
          quantity: 1,
          unitValue: 0,
          outsourced: false,
          materials: [],
        },
      ],
    },
    400,
  );
  console.log(
    'OK: OP única, metros totais, vínculo, etapas por categoria, filtros, agenda, dashboard, financeiro único, inclusão na edição, ferragem avulsa, terceiros e falta de material.',
  );
} finally {
  for (const id of orders) await api(`/orders/${id}`, 'DELETE');
  for (const product of products)
    await api(`/products/${product.id}`, 'DELETE');
  if (customer) await api(`/customers/${customer.id}`, 'DELETE');
}
