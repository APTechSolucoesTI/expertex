import {
  aggregateOrderStatus,
  billingStatus,
  businessDaysBetween,
  delayBusinessDays,
  dateOnlyInLocalTime,
  deadlineStatus,
} from './business-rules';
import {
  outsourcingStage,
  productionStage,
  orderSchema,
} from '@expertex/shared';
describe('regras críticas do PCP', () => {
  it('calcula dias úteis ignorando fim de semana', () =>
    expect(
      businessDaysBetween(new Date(2026, 8, 25), new Date(2026, 8, 29)),
    ).toBe(2));
  it('classifica atraso e conclusão antecipada', () => {
    expect(
      deadlineStatus(new Date(2026, 8, 28), null, new Date(2026, 8, 29)),
    ).toBe('OVERDUE');
    expect(deadlineStatus(new Date(2026, 8, 30), new Date(2026, 8, 29))).toBe(
      'COMPLETED_EARLY',
    );
  });
  it('suporta faturamento parcial', () => {
    expect(billingStatus(10, 0)).toBe('PENDING');
    expect(billingStatus(10, 6)).toBe('PARTIAL');
    expect(billingStatus(10, 10)).toBe('BILLED');
  });
  it('separa finalização de faturamento integral sem antecipar a produção', () => {
    expect(productionStage('COMPLETED', 10, 0)).toBe('COMPLETED');
    expect(productionStage('COMPLETED', 10, 6)).toBe('COMPLETED');
    expect(productionStage('COMPLETED', 10, 10)).toBe('BILLED');
    expect(productionStage('IN_PRODUCTION', 10, 10)).toBe('IN_PRODUCTION');
    expect(productionStage('CANCELED', 10, 10)).toBe('CANCELED');
  });
  it('acompanha terceiros com e sem retorno à fábrica', () => {
    expect(
      outsourcingStage([
        { status: 'OUTSOURCED', quantity: 10, billedQuantity: 0 },
      ]),
    ).toBe('SENT');
    expect(
      outsourcingStage([
        { status: 'COMPLETED', quantity: 10, billedQuantity: 5 },
      ]),
    ).toBe('RECEIVED');
    expect(
      outsourcingStage([
        { status: 'OUTSOURCED', quantity: 10, billedQuantity: 10 },
      ]),
    ).toBe('BILLED');
    expect(
      outsourcingStage([
        { status: 'COMPLETED', quantity: 10, billedQuantity: 10 },
        { status: 'OUTSOURCED', quantity: 5, billedQuantity: 0 },
      ]),
    ).toBe('SENT');
  });
  it('rejeita terceirização parcial de uma ordem', () => {
    const id = '123e4567-e89b-42d3-a456-426614174000';
    const input = {
      number: 'QA',
      customerId: id,
      releaseDate: new Date(),
      dueDate: new Date(),
      items: [
        { productId: id, quantity: 1, outsourced: true, thirdPartyId: id },
        { productId: id, quantity: 1, outsourced: false },
      ],
    };
    expect(orderSchema.safeParse(input).success).toBe(false);
    input.items[1] = {
      productId: id,
      quantity: 1,
      outsourced: true,
      thirdPartyId: id,
    };
    expect(orderSchema.safeParse(input).success).toBe(true);
  });
  it('mede atraso em dias úteis e não conta o fim de semana', () => {
    expect(
      delayBusinessDays(new Date(2026, 8, 25), null, new Date(2026, 8, 29)),
    ).toBe(2);
    expect(
      delayBusinessDays(new Date(2026, 8, 29), new Date(2026, 8, 28)),
    ).toBe(0);
  });
  it('interpreta uma coluna DATE do PostgreSQL pelo dia UTC armazenado', () => {
    const date = dateOnlyInLocalTime(new Date('2026-09-28T00:00:00.000Z'));
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([
      2026, 8, 28,
    ]);
  });
  it('agrega status sem perder itens em produção', () =>
    expect(aggregateOrderStatus(['COMPLETED', 'IN_PRODUCTION'])).toBe(
      'IN_PRODUCTION',
    ));
});
