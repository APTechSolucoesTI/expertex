import {
  aggregateOrderStatus,
  billingStatus,
  businessDaysBetween,
  delayBusinessDays,
  dateOnlyInLocalTime,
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
