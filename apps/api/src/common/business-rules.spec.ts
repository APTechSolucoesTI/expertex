import {
  aggregateOrderStatus,
  billingStatus,
  businessDaysBetween,
  deadlineStatus,
} from './business-rules';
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
  it('agrega status sem perder itens em produção', () =>
    expect(aggregateOrderStatus(['COMPLETED', 'IN_PRODUCTION'])).toBe(
      'IN_PRODUCTION',
    ));
});
