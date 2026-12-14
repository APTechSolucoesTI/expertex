import { materialSalesQuerySchema } from './material-sales.service';

describe('Material sales query boundaries', () => {
  it('accepts multiple categories with an inclusive valid date interval', () => {
    expect(
      materialSalesQuerySchema.parse({
        from: '2026-11-01',
        to: '2026-11-01',
        categories: 'CURTAIN,BLIND,HARDWARE',
        pageSize: '100',
      }),
    ).toMatchObject({ dateField: 'due', page: 1, pageSize: 100 });
  });
  it('rejects inverted and impossible dates', () => {
    for (const query of [
      { from: '2026-12-01', to: '2026-11-30' },
      { from: '2026-02-30' },
    ])
      expect(materialSalesQuerySchema.safeParse(query).success).toBe(false);
  });
  it('rejects arbitrary categories, identifiers and SQL expressions', () => {
    for (const query of [
      { categories: "CURTAIN'); DROP TABLE materials; --" },
      { materialId: '1 OR 1=1' },
      { customers: 'id' },
      { products: 'all' },
      { statuses: 'FINALIZADO' },
    ])
      expect(materialSalesQuerySchema.safeParse(query).success).toBe(false);
  });
  it('limits page size and prevents negative/fractional/overflow pagination', () => {
    for (const query of [
      { pageSize: 10000 },
      { page: -1 },
      { page: 1.5 },
      { page: 1000001 },
    ])
      expect(materialSalesQuerySchema.safeParse(query).success).toBe(false);
  });
});
