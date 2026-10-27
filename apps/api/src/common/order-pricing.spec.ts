import * as shared from '@expertex/shared';

describe('valor total da ordem', () => {
  it('aceita valores por item e rejeita total divergente ou valor faltante', () => {
    const id = '123e4567-e89b-42d3-a456-426614174000';
    const order = {
      number: 'MANUAL',
      customerId: id,
      releaseDate: '2026-10-27',
      dueDate: '2026-10-30',
      totalValue: 100.01,
      items: [
        { productId: id, quantity: 3, lineTotal: 75.01 },
        { productId: id, quantity: 1, lineTotal: 25 },
      ],
    };
    const parsed = shared.orderSchema.parse(order);
    expect(parsed.items[0]).toMatchObject({ lineTotal: 75.01 });
    expect(
      shared.orderSchema.safeParse({ ...order, totalValue: 100 }).success,
    ).toBe(false);
    expect(
      shared.orderSchema.safeParse({
        ...order,
        items: [order.items[0], { productId: id, quantity: 1 }],
      }).success,
    ).toBe(false);
  });
  const id = '123e4567-e89b-42d3-a456-426614174000';
  const input = {
    number: 'TOTAL-QA',
    customerId: id,
    releaseDate: '2026-10-27',
    dueDate: '2026-10-30',
    items: [{ productId: id, quantity: 3, unitValue: 0, outsourced: false }],
  };
  it('preserva o total informado e a escolha de distribuição', () => {
    const result = shared.orderSchema.parse({
      ...input,
      totalValue: 1234.56,
      distributeTotal: true,
    });
    expect(result).toMatchObject({
      totalValue: 1234.56,
      distributeTotal: true,
    });
  });
  it('aceita total zero e vazio omitido; rejeita valores inválidos e rateio sem total', () => {
    expect(shared.orderSchema.parse({ ...input, totalValue: 0 })).toMatchObject(
      { totalValue: 0, distributeTotal: false },
    );
    expect(shared.orderSchema.safeParse(input).success).toBe(true);
    for (const totalValue of [-1, 1.001, Number.NaN, Infinity])
      expect(
        shared.orderSchema.safeParse({ ...input, totalValue }).success,
      ).toBe(false);
    expect(
      shared.orderSchema.safeParse({ ...input, distributeTotal: true }).success,
    ).toBe(false);
  });
  it('rateia centavos exatamente e suporta quantidades fracionárias', () => {
    const allocate = Reflect.get(shared, 'allocateOrderTotal') as
      ((total: number, quantities: number[]) => number[]) | undefined;
    expect(allocate).toBeInstanceOf(Function);
    expect(allocate?.(100, [1, 1, 1])).toEqual([33.34, 33.33, 33.33]);
    expect(allocate?.(1, [3])).toEqual([1]);
    expect(allocate?.(100.01, [1.5, 0.5])).toEqual([75.01, 25]);
    expect(allocate?.(0, [1, 2])).toEqual([0, 0]);
  });
  it('mantém faturamento proporcional em centavos, sem ultrapassar o total', () => {
    const billed = Reflect.get(shared, 'getBilledValue') as
      ((total: number, quantity: number, billed: number) => number) | undefined;
    expect(billed).toBeInstanceOf(Function);
    expect(billed?.(1, 3, 1)).toBe(0.33);
    expect(billed?.(1, 3, 2)).toBe(0.67);
    expect(billed?.(1, 3, 3)).toBe(1);
    expect(billed?.(100.01, 1.5, 0.5)).toBe(33.34);
  });
  it('lê moeda brasileira e preserva totais exatos de item', () => {
    expect(shared.parseCurrencyInput('1.234,56')).toBe(1234.56);
    expect(shared.parseCurrencyInput('1234.56')).toBe(1234.56);
    expect(shared.parseCurrencyInput('0,00')).toBe(0);
    expect(shared.parseCurrencyInput('')).toBeUndefined();
    expect(shared.parseCurrencyInput('1,001')).toBeNaN();
    expect(
      shared.getItemTotal({ quantity: 3, unitValue: 0.33, lineTotal: 1 }),
    ).toBe(1);
    expect(
      shared.getItemTotal({ quantity: 3, unitValue: 0.33, lineTotal: null }),
    ).toBeCloseTo(0.99);
  });
});
