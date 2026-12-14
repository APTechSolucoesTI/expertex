import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';

// This suite creates and removes its own fixtures. Refuse remote databases/APIs.
const base = process.env.MATERIAL_TEST_URL ?? 'http://localhost:3001/api/v1';
const local = (value) =>
  ['localhost', '127.0.0.1', '[::1]'].includes(new URL(value).hostname);
assert.ok(
  local(base) && local(process.env.DATABASE_URL),
  'Use an isolated local database and API.',
);
const prisma = new PrismaClient();
let cookie = '';
async function request(path, expected = 200) {
  const response = await fetch(base + path, { headers: { cookie } });
  const value = await response.json();
  assert.equal(response.status, expected, JSON.stringify(value));
  return value;
}
const stamp = `MAT-SALES-${Date.now()}`;
let customer;
const products = [],
  materials = [];
const users = [];
let role;
try {
  const login = await fetch(base + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin@expertex.local',
      password: process.env.MATERIAL_TEST_PASSWORD,
    }),
  });
  assert.equal(login.status, 201);
  cookie = login.headers
    .getSetCookie()
    .map((entry) => entry.split(';')[0])
    .join('; ');
  customer = await prisma.customer.create({ data: { name: stamp } });
  for (const category of ['CURTAIN', 'BLIND', 'HARDWARE'])
    products.push(
      await prisma.product.create({
        data: {
          sku: `${stamp}-${category}`,
          description: `${stamp} ${category}`,
          category,
          unit: 'UN',
        },
      }),
    );
  for (let index = 0; index < 13; index++)
    materials.push(
      await prisma.material.create({
        data: {
          code: `${stamp}-${index}`,
          description: `${stamp} ${index === 0 ? 'Linho' : index === 1 ? 'Suporte' : `Tecido ${index}`}`,
          unit: index === 1 ? 'UN' : 'M',
          type: index === 1 ? 'COMPONENT' : 'FABRIC',
          active: index !== 0,
        },
      }),
    );
  const createOrder = (suffix, lines, extra = {}) =>
    prisma.order.create({
      data: {
        number: `${stamp}-${suffix}`,
        customerId: customer.id,
        releaseDate: new Date('2091-10-02'),
        dueDate: new Date('2091-11-01'),
        ...extra,
        items: {
          create: lines.map(
            ([
              category,
              material,
              quantity,
              unit = 'M',
              status = 'RELEASED',
              dueDate,
            ]) => ({
              productId: products[category].id,
              quantity: 7,
              unitValue: 0,
              status:
                extra.completedAt && status !== 'CANCELED'
                  ? 'COMPLETED'
                  : status,
              productionEnd:
                extra.completedAt && status !== 'CANCELED'
                  ? extra.completedAt
                  : null,
              ...(dueDate ? { dueDate: new Date(dueDate) } : {}),
              materials: {
                create: { materialId: materials[material].id, quantity, unit },
              },
            }),
          ),
        },
      },
    });
  await createOrder(
    'A',
    [
      [0, 0, 12.5],
      [1, 0, 2.25],
      [2, 1, 3, 'UN'],
      [0, 0, 1.125, 'metros'],
    ],
    { completedAt: new Date('2091-12-01T02:59:59.999Z') },
  );
  await createOrder(
    'B',
    [
      [2, 0, 4, 'M'],
      [0, 0, 2, 'UN'],
      [0, 0, 999, 'M', 'CANCELED'],
    ],
    { completedAt: new Date('2091-12-01T03:00:00.000Z') },
  );
  await createOrder('ARCHIVED', [[0, 0, 999]], { archivedAt: new Date() });
  await createOrder('OUTSIDE', [[0, 0, 999]], {
    dueDate: new Date('2091-10-31'),
  });
  await createOrder('ITEM-OUTSIDE', [
    [0, 0, 999, 'M', 'RELEASED', '2091-12-01'],
  ]);
  await createOrder('ITEM-IN', [[0, 0, 0.125, 'M', 'RELEASED', '2091-11-30']], {
    dueDate: new Date('2091-10-31'),
  });
  await createOrder(
    'RANK',
    Array.from({ length: 11 }, (_, index) => [0, index + 2, index + 1]),
  );
  const params = `from=2091-11-01&to=2091-11-30&customers=${customer.id}`;
  const get = (path, filters = '') =>
    request(`/dashboard/materials/${path}?${params}${filters}`);
  const overview = await get('overview');
  assert.equal(overview.total, 14); // 13 materials, Linho sold in two units.
  assert.equal(overview.summary.materials, 13);
  assert.equal(overview.summary.orders, 4);
  assert.equal(overview.rankingUnit, 'M');
  assert.equal(overview.top.length, 10);
  assert.equal(overview.top[0].materialId, materials[0].id);
  assert.equal(overview.top[0].quantity, 20);
  assert.deepEqual(
    overview.units.map(({ unit, quantity }) => [unit, quantity]),
    [
      ['M', 86],
      ['UN', 5],
    ],
  );
  assert.ok(
    overview.top.every(
      (row, index, rows) => !index || rows[index - 1].quantity >= row.quantity,
    ),
  );
  assert.equal((await get('overview', '&page=2')).items.length, 4);
  const selected = `&materialId=${materials[0].id}&categories=CURTAIN,BLIND`;
  const filtered = await get('overview', selected);
  assert.equal(filtered.summary.materials, 1);
  assert.equal(filtered.top[0].quantity, 16);
  assert.equal(filtered.summary.orders, 3);
  const detail = await get('sales', selected + '&unit=M');
  assert.equal(detail.units[0].quantity, 16);
  assert.equal(detail.total, 4);
  assert.equal(detail.orders, 2);
  assert.equal(
    detail.items.reduce((sum, row) => sum + row.quantity, 0),
    16,
  );
  assert.ok(
    detail.items.every(
      (row) => ['CURTAIN', 'BLIND'].includes(row.category) && row.unit === 'M',
    ),
  );
  assert.ok(detail.items.every((row) => row.date.startsWith('2091-10-02')));
  assert.equal(
    (
      await get(
        'overview',
        `&materialId=${materials[0].id}&categories=HARDWARE`,
      )
    ).top[0].quantity,
    4,
  );
  assert.equal((await get('overview', '&unit=UN')).top[0].quantity, 3);
  assert.equal((await get('overview', '&search=Linho')).total, 2);
  assert.equal((await get('overview', '&search=%25')).total, 0);
  assert.equal((await get('overview', '&search=nao-existe')).total, 0);
  const completion = await get(
    'overview',
    `&dateField=completion&materialId=${materials[0].id}`,
  );
  assert.equal(completion.top[0].quantity, 15.875); // Last millisecond of November in São Paulo included.
  const options = await request(
    `/dashboard/materials/options?search=${stamp}&pageSize=10`,
  );
  assert.equal(options.total, 13);
  assert.equal(options.items.length, 10);
  assert.equal(
    (
      await request(
        `/dashboard/materials/options?search=${stamp}&pageSize=10&page=2`,
      )
    ).items.length,
    3,
  );
  assert.ok(
    (await request(`/dashboard/materials/options?search=Linho`)).items.some(
      (row) => row.id === materials[0].id,
    ),
  );
  for (const invalid of [
    '&categories=BOGUS',
    '&materialId=invalid',
    '&from=2091-12-31',
    '&pageSize=1000',
    '&customers=invalid',
  ])
    await request(`/dashboard/materials/overview?${params}${invalid}`, 400);
  const unauthenticated = await fetch(base + '/dashboard/materials/overview');
  assert.equal(unauthenticated.status, 401);
  const permission = await prisma.permission.findUniqueOrThrow({
    where: { key: 'dashboard:view' },
  });
  role = await prisma.role.create({
    data: {
      name: stamp,
      permissions: { create: { permissionId: permission.id } },
    },
  });
  for (const allowed of [false, true]) {
    const email = `${stamp}-${allowed}@qa.local`.toLowerCase();
    const password = 'Isolated-local-test-only!2026';
    const user = await prisma.user.create({
      data: {
        name: stamp,
        email,
        passwordHash: await hash(password, 4),
        ...(allowed ? { roles: { create: { roleId: role.id } } } : {}),
      },
    });
    users.push(user);
    const login = await fetch(base + '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(login.status, 201);
    cookie = login.headers
      .getSetCookie()
      .map((entry) => entry.split(';')[0])
      .join('; ');
    for (const path of ['overview', 'sales', 'options'])
      await request(
        `/dashboard/materials/${path}?${params}`,
        allowed ? 200 : 403,
      );
  }
  console.log(
    'OK: quantities, historical units, mixed categories, archived/canceled exclusions, item deadlines, completion timezone, pagination, ranking, searches, validation and authentication.',
  );
} finally {
  await prisma.refreshToken.deleteMany({
    where: { userId: { in: users.map((row) => row.id) } },
  });
  await prisma.user.deleteMany({
    where: { id: { in: users.map((row) => row.id) } },
  });
  if (role) await prisma.role.delete({ where: { id: role.id } });
  if (customer)
    await prisma.order.deleteMany({ where: { customerId: customer.id } });
  await prisma.material.deleteMany({
    where: { id: { in: materials.map((row) => row.id) } },
  });
  await prisma.product.deleteMany({
    where: { id: { in: products.map((row) => row.id) } },
  });
  if (customer) await prisma.customer.delete({ where: { id: customer.id } });
  await prisma.$disconnect();
}
