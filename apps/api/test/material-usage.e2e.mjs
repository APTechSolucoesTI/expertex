import assert from 'node:assert/strict';
const base = process.env.TEST_API_URL;
if (!base || !process.env.TEST_EMAIL || !process.env.TEST_PASSWORD)
  throw new Error(
    'Informe TEST_API_URL, TEST_EMAIL e TEST_PASSWORD para um ambiente de testes.',
  );
let cookie = '';
async function api(path, method = 'GET', data, status) {
  const r = await fetch(base + path, {
    method,
    headers: { cookie, 'content-type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined,
  });
  if (r.headers.getSetCookie().length)
    cookie = r.headers
      .getSetCookie()
      .map((v) => v.split(';')[0])
      .join(';');
  const text = await r.text();
  if (status) assert.equal(r.status, status, text);
  else assert.ok(r.ok, text);
  return text ? JSON.parse(text) : null;
}
await api('/auth/login', 'POST', {
  email: process.env.TEST_EMAIL,
  password: process.env.TEST_PASSWORD,
});
const stamp = Date.now();
const prefix = 'MAT-USAGE-' + stamp;
const mats = [];
const products = [];
let order;
try {
  for (const usage of ['CURTAIN', 'BLIND', 'COMMON', 'HARDWARE'])
    mats.push(
      await api('/materials', 'POST', {
        code: prefix + '-' + usage,
        description: prefix + ' ' + usage,
        type: 'FABRIC',
        unit: 'M',
        usage,
        active: true,
      }),
    );
  await api('/materials/' + mats[0].id, 'PATCH', {
    description: prefix + ' cortina atualizada',
  });
  assert.equal(
    (await api('/materials/' + mats[0].id)).usage,
    'CURTAIN',
    'PATCH parcial deve preservar a aplicação',
  );
  for (const category of ['CURTAIN', 'BLIND', 'HARDWARE'])
    products.push(
      await api('/products', 'POST', {
        description: prefix + ' ' + category,
        category,
        unit: 'UN',
        active: true,
      }),
    );
  for (const usage of ['CURTAIN', 'BLIND', 'COMMON', 'HARDWARE']) {
    const list = await api(
      '/materials?search=' + prefix + '&materialUsage=' + usage,
    );
    assert.equal(list.total, 1);
    assert.equal(list.items[0].usage, usage);
  }
  for (const product of products) {
    for (const path of ['/materials', '/orders/edit-options/materials']) {
      const list = await api(
        path +
          '?search=' +
          prefix +
          '&productId=' +
          product.id +
          '&pageSize=10',
      );
      assert.equal(list.total, 2);
      const ids = list.items.map((m) => m.id);
      assert.ok(
        ids.includes(mats.find((m) => m.usage === product.category).id),
      );
      assert.ok(ids.includes(mats[2].id));
      assert.ok(
        !ids.includes(
          mats.find((m) => m.usage !== 'COMMON' && m.usage !== product.category)
            .id,
        ),
      );
    }
  }
  const defaultMaterial = await api('/materials', 'POST', {
    code: prefix + '-DEFAULT',
    description: prefix + ' default',
    type: 'OTHER',
    unit: 'UN',
  });
  assert.equal(defaultMaterial.usage, 'COMMON');
  await api('/materials/' + defaultMaterial.id, 'DELETE');
  const customer = (await api('/customers')).items[0];
  assert.ok(customer);
  const payload = {
    number: prefix,
    customerId: customer.id,
    releaseDate: '2026-11-12',
    dueDate: '2026-11-20',
    items: [
      {
        productId: products[0].id,
        quantity: 1,
        unitValue: 0,
        outsourced: false,
        materials: [{ materialId: mats[1].id, quantity: 1, unit: 'M' }],
      },
    ],
  };
  await api('/orders', 'POST', payload, 400);
  payload.items[0].materials[0].materialId = mats[2].id;
  order = await api('/orders', 'POST', payload);
  await api('/materials/' + mats[2].id, 'PATCH', { usage: 'BLIND' });
  const edit = {
    number: order.number,
    customerId: customer.id,
    releaseDate: '2026-11-12',
    dueDate: '2026-11-21',
    notes: 'Histórico preservado',
    expectedUpdatedAt: order.updatedAt,
    items: [
      {
        id: order.items[0].id,
        productId: products[0].id,
        quantity: 1,
        dueDate: '2026-11-21',
        notes: '',
        materials: payload.items[0].materials,
      },
    ],
  };
  await api('/orders/' + order.id, 'PATCH', edit);
  const saved = await api('/orders/' + order.id);
  assert.equal(saved.items[0].materials[0].material.id, mats[2].id);
  edit.expectedUpdatedAt = saved.updatedAt;
  edit.items[0].materials = [
    { materialId: mats[1].id, quantity: 1, unit: 'M' },
  ];
  await api('/orders/' + order.id, 'PATCH', edit, 400);
  console.log(
    'OK: CRUD, filtros, categoria+comum, paginação, default COMMON, validação API e vínculos históricos.',
  );
} finally {
  if (order) await api('/orders/' + order.id, 'DELETE');
  for (const m of mats) await api('/materials/' + m.id, 'DELETE');
  for (const p of products) await api('/products/' + p.id, 'DELETE');
}
