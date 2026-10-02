import { buildCapacitySeries, productionDay } from './production-capacity';

describe('capacidade diária de produção', () => {
  const plan = { capacity: 100, workingDays: [1, 2, 3, 4, 5] };
  it('repete o padrão nos dias úteis e aplica exceções inclusive no sábado', () => {
    const result = buildCapacitySeries({
      from: '2026-10-02',
      to: '2026-10-05',
      plan,
      exceptions: [
        { date: '2026-10-02', capacity: 0 },
        { date: '2026-10-03', capacity: 50 },
      ],
      items: [],
    });
    expect(result.daily.map((row) => row.capacity)).toEqual([0, 50, 0, 100]);
    expect(result.summary.capacity).toBe(150);
    expect(result.summary.exceptionDays).toBe(2);
  });
  it('separa o prazo planejado da conclusão real, inclusive quando caem em períodos diferentes', () => {
    const result = buildCapacitySeries({
      from: '2026-10-01',
      to: '2026-10-02',
      plan,
      exceptions: [],
      items: [
        { dueDate: '2026-09-30', completedDate: '2026-10-01', quantity: 45 },
        { dueDate: '2026-10-02', completedDate: null, quantity: 110 },
        { dueDate: '2026-10-01', completedDate: '2026-10-03', quantity: 10 },
      ],
    });
    expect(result.summary).toMatchObject({
      planned: 120,
      produced: 45,
      overloadedDays: 1,
      excess: 10,
    });
    expect(result.daily[0].produced).toBe(45);
    expect(result.daily[1].planned).toBe(110);
  });
  it('não esconde sobrecarga diária compensando com ociosidade em outro dia', () => {
    const result = buildCapacitySeries({
      from: '2026-10-01',
      to: '2026-12-05',
      plan,
      exceptions: [],
      items: [
        { dueDate: '2026-10-02', completedDate: '2026-10-02', quantity: 150 },
      ],
    });
    expect(result.grouping).toBe('week');
    expect(result.summary.overloadedDays).toBe(1);
    expect(result.summary.excess).toBe(50);
    expect(result.points.reduce((sum, row) => sum + row.capacity, 0)).toBe(
      result.summary.capacity,
    );
    expect(result.points.reduce((sum, row) => sum + row.excess, 0)).toBe(50);
  });
  it('calcula São Paulo mesmo quando a conclusão foi registrada depois da meia-noite UTC', () => {
    expect(productionDay(new Date('2026-10-03T01:30:00Z'))).toBe('2026-10-02');
  });
  it('mantém um único dia e quantidades fracionárias sem NaN', () => {
    const result = buildCapacitySeries({
      from: '2026-10-02',
      to: '2026-10-02',
      plan: { capacity: 10.5, workingDays: [5] },
      exceptions: [],
      items: [
        { dueDate: '2026-10-02', completedDate: '2026-10-02', quantity: 1.25 },
      ],
    });
    expect(result.points).toHaveLength(1);
    expect(result.summary).toMatchObject({
      capacity: 10.5,
      planned: 1.25,
      produced: 1.25,
      excess: 0,
    });
  });
});
