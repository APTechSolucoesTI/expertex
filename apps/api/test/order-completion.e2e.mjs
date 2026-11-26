import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';

const base = process.env.TEST_API_URL;
if (
  !base ||
  !['localhost', '127.0.0.1'].includes(new URL(base).hostname) ||
  !process.env.DATABASE_URL?.includes('localhost:55435/')
)
  throw new Error('Execute somente na API e no banco isolados de QA.');
const prisma = new PrismaClient();
let cookie = '';
const ids = [];
let customer;
async function api(path, method = 'GET', body, expected = 200) {
  const response = await fetch(base + path, {
    method,
    headers: { cookie, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length)
    cookie = cookies.map((value) => value.split(';')[0]).join('; ');
  const text = await response.text();
  assert.equal(response.status, expected, text);
  return response.headers.get('content-type')?.includes('json')
    ? JSON.parse(text)
    : text;
}
try {
  await api(
    '/auth/login',
    'POST',
    { email: process.env.TEST_EMAIL, password: process.env.TEST_PASSWORD },
    201,
  );
  customer = await api(
    '/customers',
    'POST',
    { name: `QA completion ${Date.now()}` },
    201,
  );
  const product = (await api('/products')).items[0];
  async function create(number, count = 1) {
    const order = await api(
      '/orders',
      'POST',
      {
        number: `QA-COMPLETION-${Date.now()}-${number}`,
        customerId: customer.id,
        releaseDate: '2026-10-01',
        dueDate: '2026-10-30',
        items: Array.from({ length: count }, () => ({
          productId: product.id,
          quantity: 1,
          unitValue: 10,
          outsourced: false,
          materials: [],
        })),
      },
      201,
    );
    ids.push(order.id);
    return order;
  }
  const partial = await create('partial', 2);
  for (const item of partial.items)
    await api(`/orders/items/${item.id}/status`, 'PATCH', {
      status: 'IN_PRODUCTION',
    });
  const attempts = await Promise.all(
    [1, 2].map(() =>
      fetch(`${base}/orders/items/${partial.items[0].id}/status`, {
        method: 'PATCH',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'COMPLETED' }),
      }),
    ),
  );
  assert.deepEqual(
    attempts.map((response) => response.status).sort(),
    [200, 400],
  );
  assert.equal(
    await prisma.productionEvent.count({
      where: { orderItemId: partial.items[0].id, newStatus: 'COMPLETED' },
    }),
    1,
  );
  assert.equal((await api(`/orders/${partial.id}`)).completedAt, null);
  await api(`/orders/items/${partial.items[1].id}/status`, 'PATCH', {
    status: 'COMPLETED',
  });
  let saved = await api(`/orders/${partial.id}`);
  assert.equal(
    Date.parse(saved.completedAt),
    Math.max(...saved.items.map((item) => Date.parse(item.productionEnd))),
  );
  await api(`/orders/items/${partial.items[1].id}/status`, 'PATCH', {
    status: 'IN_PRODUCTION',
  });
  assert.equal((await api(`/orders/${partial.id}`)).completedAt, null);
  await api(`/orders/items/${partial.items[1].id}/status`, 'PATCH', {
    status: 'COMPLETED',
  });
  saved = await api(`/orders/${partial.id}`);
  await api(
    `/orders/items/${partial.items[1].id}/billing`,
    'POST',
    { quantity: 1 },
    201,
  );
  assert.equal(
    (await api(`/orders/${partial.id}`)).completedAt,
    saved.completedAt,
  );
  await api(`/orders/${partial.id}`, 'DELETE');

  const grouped = await create('grouped', 2);
  await api(`/orders/${grouped.id}/status`, 'PATCH', {
    status: 'IN_PRODUCTION',
  });
  await api(`/orders/${grouped.id}/status`, 'PATCH', { status: 'COMPLETED' });
  assert.ok((await api(`/orders/${grouped.id}`)).completedAt);
  await api(`/orders/${grouped.id}`, 'DELETE');

  const outsourced = await create('outsourced');
  const party = (await api('/third-parties')).items[0];
  await api(
    `/orders/${outsourced.id}/outsource`,
    'POST',
    { thirdPartyId: party.id },
    201,
  );
  await api(`/orders/${outsourced.id}/receive`, 'POST', undefined, 201);
  assert.ok((await api(`/orders/${outsourced.id}`)).completedAt);
  await api(`/orders/${outsourced.id}`, 'DELETE');

  for (const [label, date] of [
    ['first', '2026-11-01T03:00:00.000Z'],
    ['last', '2026-12-01T02:59:59.999Z'],
    ['outside', '2026-12-01T03:00:00.000Z'],
  ]) {
    const order = await create(label);
    await prisma.orderItem.updateMany({
      where: { orderId: order.id },
      data: { status: 'COMPLETED', productionEnd: new Date(date) },
    });
  }
  const params = `from=2026-11-01&to=2026-11-30&dateField=completion&customers=${customer.id}`;
  const overview = await api(`/dashboard/overview?${params}`);
  assert.equal(overview.cards.orders, 2);
  assert.equal(
    overview.monthly.find((row) => row.month === '2026-11').delivered,
    2,
  );
  assert.equal((await api(`/reports?${params}`)).cards.orders, 2);
  assert.equal(
    (await api(`/dashboard/drilldown?metric=all&${params}`)).total,
    2,
  );
  assert.equal(
    (
      await api(
        `/reports?${params.replace('dateField=completion', 'dateField=due')}`,
      )
    ).cards.orders,
    0,
  );
  const csv = await api(`/reports/export.csv?${params}`);
  assert.ok(csv.includes('Finalização da OP'));
  assert.ok(csv.includes('2026-11-30'));
  await api('/reports?from=2026-11-30&to=2026-11-01', 'GET', undefined, 400);

  const recovery = [];
  for (const source of ['event', 'audit', 'import']) {
    const order = await create(source);
    const item = order.items[0];
    recovery.push(order);
    await prisma.orderItem.update({
      where: { id: item.id },
      data: { status: 'COMPLETED', productionEnd: null },
    });
    if (source !== 'audit')
      await prisma.productionEvent.create({
        data: {
          orderItemId: item.id,
          previousStatus: source === 'event' ? 'IN_PRODUCTION' : null,
          newStatus: 'COMPLETED',
          occurredAt: new Date('2026-11-15T14:00:00Z'),
          note: source === 'import' ? 'Importado da linha 1' : 'Finalizado',
        },
      });
    else
      await prisma.auditLog.create({
        data: {
          action: 'CHANGE_STATUS',
          entity: 'OrderItem',
          entityId: item.id,
          oldValue: { status: 'IN_PRODUCTION' },
          newValue: { status: 'COMPLETED' },
          createdAt: new Date('2026-11-15T14:00:00Z'),
        },
      });
  }
  const migration = await readFile(
    new URL(
      '../prisma/migrations/202611260001_order_completion/migration.sql',
      import.meta.url,
    ),
    'utf8',
  );
  const recoverySql = migration.slice(
    migration.indexOf('WITH evidence'),
    migration.indexOf('CREATE FUNCTION'),
  );
  for (const statement of recoverySql
    .split(';')
    .filter((value) => value.trim()))
    await prisma.$executeRawUnsafe(statement);
  for (let index = 0; index < recovery.length; index++) {
    const recovered = await api(`/orders/${recovery[index].id}`);
    assert.equal(
      recovered.completedAt,
      index === 2 ? null : '2026-11-15T14:00:00.000Z',
    );
  }
  const historic = await api(
    `/dashboard/overview?from=2026-10-01&to=2026-10-30&customers=${customer.id}`,
  );
  // 1/nov é domingo: a conclusão após sexta-feira continua no prazo em dias úteis.
  // São cinco itens com data, sendo um pontual. O importado sem data fica fora da base.
  assert.equal(historic.cards.onTimeRate, 20);
  assert.equal(historic.cards.lateRate, 80);
  console.log(
    'OK: conclusão parcial/total, reabertura, faturamento, limites inclusivos SP, outubro concluído em novembro, dashboard/analítico/relatório/CSV e recuperação sem usar data de importação.',
  );
} finally {
  if (ids.length)
    await prisma.order.updateMany({
      where: { id: { in: ids } },
      data: { archivedAt: new Date() },
    });
  if (customer)
    await prisma.customer.update({
      where: { id: customer.id },
      data: { active: false },
    });
  await prisma.$disconnect();
}
