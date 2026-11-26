import {
  dashboardPeriodSchema,
  dashboardPeriodWhere,
} from './dashboard-period';

describe('período por prazo ou finalização', () => {
  it('filtra a conclusão da OP pelo dia inteiro de São Paulo, sem restringir o prazo', () => {
    const where = dashboardPeriodWhere(
      '2026-11-01',
      '2026-11-30',
      'completion',
    );
    expect(where).toEqual({
      status: { not: 'CANCELED' },
      order: {
        completedAt: {
          gte: new Date('2026-11-01T03:00:00Z'),
          lte: new Date('2026-12-01T02:59:59.999Z'),
        },
      },
    });
  });
  it('inclui o primeiro e o último dia do prazo armazenado como DATE', () => {
    expect(dashboardPeriodWhere('2026-11-01', '2026-11-30')).toMatchObject({
      OR: [
        {
          dueDate: {
            gte: new Date('2026-11-01T00:00:00Z'),
            lte: new Date('2026-11-30T00:00:00Z'),
          },
        },
        { dueDate: null },
      ],
    });
  });
  it('rejeita datas inexistentes, intervalos invertidos e campos desconhecidos', () => {
    expect(
      dashboardPeriodSchema.safeParse({ from: '2026-02-30' }).success,
    ).toBe(false);
    expect(
      dashboardPeriodSchema.safeParse({ from: '2026-11-30', to: '2026-11-01' })
        .success,
    ).toBe(false);
    expect(
      dashboardPeriodSchema.safeParse({ dateField: 'updatedAt' }).success,
    ).toBe(false);
  });
});
