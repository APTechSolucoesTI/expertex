/** Soma os valores dos itens em centavos, sem acumular erros de ponto flutuante. */
export function sumOrderItemTotals(values: number[]): number {
  let cents = BigInt(0);
  for (const value of values) {
    if (
      !Number.isFinite(value) ||
      value < 0 ||
      Number(value.toFixed(2)) !== value
    )
      throw new Error(
        "Informe valores válidos nos itens, com até duas casas decimais.",
      );
    cents += BigInt(value.toFixed(2).replace(".", ""));
  }
  if (cents > BigInt("99999999999999"))
    throw new Error("A soma dos itens excede o valor total permitido.");
  return Number(cents) / 100;
}

/** Distribuição em centavos, proporcional à quantidade, com desempate pela ordem dos itens. */
export function allocateOrderTotal(
  total: number,
  quantities: number[],
): number[] {
  if (
    !Number.isFinite(total) ||
    total < 0 ||
    total > 999999999999.99 ||
    Number(total.toFixed(2)) !== total ||
    !quantities.length
  )
    throw new Error("Valor total inválido.");
  const cents = BigInt(total.toFixed(2).replace(".", ""));
  const weights = quantities.map((quantity) => {
    if (
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      quantity > 999999999.999 ||
      Number(quantity.toFixed(3)) !== quantity
    )
      throw new Error("Quantidade inválida.");
    return BigInt(quantity.toFixed(3).replace(".", ""));
  });
  const zero = BigInt(0);
  const one = BigInt(1);
  const weight = weights.reduce((sum, value) => sum + value, zero);
  const allocated = weights.map((value, index) => ({
    index,
    cents: (cents * value) / weight,
    remainder: (cents * value) % weight,
  }));
  let remaining =
    cents - allocated.reduce((sum, value) => sum + value.cents, zero);
  const priority = [...allocated].sort((a, b) =>
    a.remainder === b.remainder
      ? a.index - b.index
      : a.remainder > b.remainder
        ? -1
        : 1,
  );
  for (const entry of priority) {
    if (remaining === zero) break;
    entry.cents += one;
    remaining -= one;
  }
  return allocated.map((entry) => Number(entry.cents) / 100);
}

export function getItemTotal(item: {
  quantity: number;
  unitValue: number | null;
  lineTotal?: number | null;
}) {
  return item.lineTotal ?? item.quantity * (item.unitValue ?? 0);
}

export function getBilledValue(
  total: number,
  quantity: number,
  billedQuantity: number,
) {
  if (quantity <= 0 || billedQuantity <= 0) return 0;
  const cents = BigInt(total.toFixed(2).replace(".", ""));
  const full = BigInt(quantity.toFixed(3).replace(".", ""));
  const billed = BigInt(
    Math.min(quantity, billedQuantity).toFixed(3).replace(".", ""),
  );
  return Number((cents * billed + full / BigInt(2)) / full) / 100;
}

export function parseCurrencyInput(value: string | number): number | undefined {
  if (typeof value === "number") return value;
  const text = value.trim();
  if (!text) return undefined;
  const normalized = text.includes(",")
    ? text.replace(/\./g, "").replace(",", ".")
    : text;
  return /^\d+(?:\.\d{1,2})?$/.test(normalized)
    ? Number(normalized)
    : Number.NaN;
}
