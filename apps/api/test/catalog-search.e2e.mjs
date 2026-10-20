import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';

const base = process.env.CATALOG_TEST_URL ?? 'http://localhost:3001/api/v1';
const databaseUrl =
  process.env.DATABASE_URL ??
  'postgresql://postgres:postgres@localhost:55432/expertex?schema=public';
for (const target of [base, databaseUrl]) {
  if (!['localhost', '127.0.0.1'].includes(new URL(target).hostname))
    throw new Error(
      'Catalog search tests require an isolated local database and API.',
    );
}
const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
let cookie = '';
async function request(path, method = 'GET', body, expected = 200) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', cookie },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.headers.getSetCookie().length)
    cookie = response.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ');
  assert.equal(response.status, expected, path);
  return response.json();
}
const stamp = Date.now();
const prefix = `ZZZ Busca ${stamp}`;
try {
  const rows = Array.from({ length: 120 }, (_, index) => ({
    number: String(index + 1).padStart(3, '0'),
  }));
  await prisma.customer.createMany({
    data: rows.map(({ number }) => ({
      name: `${prefix} cliente ${number}`,
      tradeName: `Fantasia ${stamp} ${number}`,
    })),
  });
  await prisma.product.createMany({
    data: rows.map(({ number }) => ({
      description: `${prefix} produto ${number}`,
      sku: `QS-${stamp}-${number}`,
      category: 'CURTAIN',
      unit: 'UN',
    })),
  });
  await prisma.material.createMany({
    data: rows.map(({ number }) => ({
      description: `${prefix} material ${number}`,
      code: `QM-${stamp}-${number}`,
      type: 'FABRIC',
      unit: 'M',
    })),
  });
  await prisma.thirdParty.createMany({
    data: rows
      .slice(0, 35)
      .map(({ number }) => ({ name: `${prefix} terceiro ${number}` })),
  });
  await prisma.thirdParty.create({
    data: { name: `${prefix} terceiro inativo`, active: false },
  });
  await request(
    '/auth/login',
    'POST',
    {
      email: 'admin@expertex.local',
      password: process.env.CATALOG_TEST_PASSWORD ?? 'ExpertexQA!2026',
    },
    201,
  );
  const fixtures = { prefix };
  for (const [resource, name] of [
    ['customers', 'cliente'],
    ['products', 'produto'],
    ['materials', 'material'],
  ]) {
    const search = encodeURIComponent(`${prefix} ${name}`);
    const seen = [];
    for (let page = 1; page <= 4; page++) {
      const result = await request(
        `/${resource}?search=${search}&page=${page}&pageSize=30`,
      );
      assert.equal(result.total, 120);
      assert.equal(result.items.length, 30);
      seen.push(...result.items);
    }
    assert.equal(new Set(seen.map((item) => item.id)).size, 120);
    const target = seen.at(-1);
    const first = await request(`/${resource}?pageSize=100`);
    assert.ok(
      !first.items.some((item) => item.id === target.id),
      'Target must reproduce the first-100 limitation',
    );
    const byCode = await request(
      `/${resource}?search=${encodeURIComponent(target.code ?? target.sku)}&pageSize=30`,
    );
    assert.ok(byCode.items.some((item) => item.id === target.id));
    const byName = await request(
      `/${resource}?search=${encodeURIComponent(`${prefix} ${name} 120`.toLowerCase())}&pageSize=30`,
    );
    assert.equal(byName.items[0].id, target.id);
    fixtures[resource] = target;
  }
  const trade = await request(
    `/customers?search=${encodeURIComponent(`Fantasia ${stamp} 120`)}&pageSize=30`,
  );
  assert.equal(trade.items[0].id, fixtures.customers.id);
  const first = await request(
    `/third-parties/options?search=${encodeURIComponent(prefix)}&page=1`,
  );
  const second = await request(
    `/third-parties/options?search=${encodeURIComponent(prefix)}&page=2`,
  );
  assert.equal(first.total, 35);
  assert.equal(first.items.length, 30);
  assert.equal(second.items.length, 5);
  assert.equal(
    new Set([...first.items, ...second.items].map((item) => item.id)).size,
    35,
  );
  const legacy = await request(
    `/third-parties/options?search=${encodeURIComponent(prefix)}`,
  );
  assert.ok(Array.isArray(legacy));
  assert.equal(legacy.length, 30);
  fixtures.thirdParty = second.items.at(-1);
  await request('/third-parties/options?page=0', 'GET', undefined, 400);
  const authenticated = cookie;
  cookie = '';
  await request('/third-parties/options?page=1', 'GET', undefined, 401);
  cookie = authenticated;
  if (process.env.CATALOG_TEST_FIXTURE_FILE)
    writeFileSync(
      process.env.CATALOG_TEST_FIXTURE_FILE,
      JSON.stringify(fixtures),
    );
  console.log(
    JSON.stringify({
      status: 'passed',
      checks: [
        '120 records per catalog',
        'search beyond first 100',
        'case-insensitive names and codes',
        'customer trade name',
        'third party pagination and active filter',
        'legacy API compatibility',
        'validation and authentication',
      ],
    }),
  );
} finally {
  await prisma.$disconnect();
}
