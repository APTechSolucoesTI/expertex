import assert from 'node:assert/strict';
const base = process.env.TEST_API_URL;
if (!base || !process.env.TEST_EMAIL || !process.env.TEST_PASSWORD) throw new Error('Configure TEST_API_URL, TEST_EMAIL e TEST_PASSWORD em ambiente de testes.');
let cookie = '';
async function api(path, method = 'GET', data) {
  const response = await fetch(base + path, { method, headers: { cookie, 'content-type': 'application/json' }, body: data ? JSON.stringify(data) : undefined });
  if (response.headers.getSetCookie().length) cookie = response.headers.getSetCookie().map((value) => value.split(';')[0]).join(';');
  const text = await response.text(); assert.ok(response.ok, text); return JSON.parse(text);
}
await api('/auth/login', 'POST', { email: process.env.TEST_EMAIL, password: process.env.TEST_PASSWORD });
const stamp = Date.now();
const customer = await api('/customers', 'POST', { name: `Categoria QA ${stamp}` });
const curtain = await api('/products', 'POST', { description: `Cortina QA ${stamp}`, category: 'CURTAIN', unit: 'UN' });
const blind = await api('/products', 'POST', { description: `Persiana QA ${stamp}`, category: 'BLIND', unit: 'UN' });
const order = await api('/orders', 'POST', { number: `CAT-QA-${stamp}`, customerId: customer.id, releaseDate: '2026-11-12', dueDate: '2026-11-20', items: [{ productId: curtain.id, quantity: 3, unitValue: 10, outsourced: false, materials: [] }, { productId: blind.id, quantity: 7, unitValue: 20, outsourced: false, materials: [] }] });
try {
  for (const view of ['production', 'calendar']) {
    for (const [category, qty, value] of [['CURTAIN', 3, 30], ['BLIND', 7, 140], ['', 10, 170]]) {
      const result = await api(`/orders?view=${view}&search=${order.number}${category ? `&category=${category}` : ''}`);
      assert.equal(result.total, 1); assert.equal(result.items[0].totalQuantity, qty); assert.equal(result.items[0].totalValue, value);
      assert.equal(result.items[0].items.length, category ? 1 : 2);
      if (category) assert.ok(result.items[0].items.every((item) => item.product.category === category));
    }
  }
  for (const category of ['CURTAIN', 'BLIND']) {
    const data = await api(`/dashboard/overview?from=2026-11-01&to=2026-11-30&customerId=${customer.id}&categories=${category}`);
    assert.equal(data.cards.quantity, category === 'CURTAIN' ? 3 : 7);
  }
  const detail = await api(`/orders/${order.id}`); assert.equal(detail.items.length, 2);
  const mismatch = await api(`/orders?search=${order.number}&category=HARDWARE`); assert.equal(mismatch.total, 0);
  const fixed = await api('/orders', 'POST', { number: `CAT-FIXED-${stamp}`, customerId: customer.id, releaseDate: '2026-11-12', dueDate: '2026-11-20', totalValue: 1000, distributeTotal: false, items: [{ productId: curtain.id, quantity: 3, unitValue: 0, outsourced: false, materials: [] }, { productId: blind.id, quantity: 7, unitValue: 0, outsourced: false, materials: [] }] });
  try {
    const scoped = await api(`/orders?view=production&search=${fixed.number}&category=CURTAIN`);
    // A criação atual já distribui o total nos itens (3 de 10 unidades = R$300).
    assert.equal(scoped.items[0].totalValue, 300);
    assert.equal(scoped.items[0].partialCategoryView, true);
    assert.equal((await api(`/orders/${fixed.id}`)).totalValue, 1000);
  } finally { await api(`/orders/${fixed.id}`, 'DELETE'); }
  console.log(JSON.stringify({ result: 'OK', orderId: order.id, number: order.number, checks: ['OP mista', 'agenda', 'lista/kanban', 'quantidades e valores por item', 'dashboard', 'Todos mantém itens', 'detalhe completo', 'categoria sem correspondência'] }));
} finally { await api(`/orders/${order.id}`, 'DELETE'); }
