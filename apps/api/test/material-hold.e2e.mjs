// Execute somente em ambiente de testes, com TEST_API_URL, TEST_EMAIL e TEST_PASSWORD.
import assert from 'node:assert/strict';
const base = process.env.TEST_API_URL;
if (!base || !process.env.TEST_EMAIL || !process.env.TEST_PASSWORD) throw new Error('Configure TEST_API_URL, TEST_EMAIL e TEST_PASSWORD para um ambiente de testes.');
let cookie = '';
async function request(path, method = 'GET', data, expected = 200) {
  const response = await fetch(base + path, { method, headers: { cookie, 'content-type': 'application/json' }, body: data ? JSON.stringify(data) : undefined });
  if (response.headers.getSetCookie().length) cookie = response.headers.getSetCookie().map((value) => value.split(';')[0]).join(';');
  const body = await response.json();
  assert.equal(response.status, expected, JSON.stringify(body));
  return body;
}
await request('/auth/login', 'POST', { email: process.env.TEST_EMAIL, password: process.env.TEST_PASSWORD }, 201);
const customers = await request('/customers');
const products = await request('/products');
assert.ok(customers.items.length && products.items.length, 'Cadastre um cliente e um produto no ambiente de testes.');
for (let index = 0; index < 3; index++) {
  const order = await request('/orders', 'POST', { number: `QA-MATERIAL-${Date.now()}-${index}`, customerId: customers.items[0].id, releaseDate: '2026-10-30', dueDate: '2026-11-10', items: [{ productId: products.items[0].id, quantity: 1, unitValue: 0, materials: [], outsourced: false }] }, 201);
  try {
    await request(`/orders/${order.id}/status`, 'PATCH', { status: 'IN_PRODUCTION' });
    await request(`/orders/${order.id}/material-hold`, 'PATCH', { reason: '  ' }, 400);
    await request(`/orders/${order.id}/material-hold`, 'PATCH', { reason: 'Falta tecido' });
    const paused = await request(`/orders/${order.id}`);
    assert.equal(paused.materialHoldReason, 'Falta tecido');
    assert.equal(paused.items[0].status, 'IN_PRODUCTION');
    await request(`/orders/${order.id}/status`, 'PATCH', { status: 'COMPLETED' }, 400);
    await request(`/orders/${order.id}/material-hold`, 'PATCH', { reason: null });
    assert.equal((await request(`/orders/${order.id}`)).items[0].status, 'IN_PRODUCTION');
    // Corrida real: a OP nunca pode ficar simultaneamente concluída e pausada.
    await Promise.all([
      fetch(base + `/orders/${order.id}/material-hold`, { method: 'PATCH', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ reason: 'Falta tecido' }) }),
      fetch(base + `/orders/${order.id}/status`, { method: 'PATCH', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ status: 'COMPLETED' }) }),
    ]);
    const raced = await request(`/orders/${order.id}`);
    assert.ok(!(raced.materialHoldReason && raced.operationalStatus === 'COMPLETED'));
    if (raced.materialHoldReason) {
      await request(`/orders/${order.id}/cancel`, 'POST', undefined, 201);
      assert.equal((await request(`/orders/${order.id}`)).materialHoldReason, null);
      await request(`/orders/items/${order.items[0].id}/status`, 'PATCH', { status: 'WAITING' });
    }
  } finally {
    await request(`/orders/${order.id}`, 'DELETE');
  }
}
console.log('Material hold: persistência, retomada, validação, cancelamento e concorrência OK.');
