const moneyKeys = new Set([
  'unitValue',
  'totalValue',
  'billedValue',
  'productionValue',
  'pendingValue',
  'atRiskValue',
  'averageTicket',
  'unallocatedValue',
  'referenceValue',
  'referenceBilledValue',
]);
const moneySeries = new Set([
  'topProducts',
  'delayedProducts',
  'topCustomers',
  'delayedCustomers',
  'aging',
  'summary',
]);

/** Mesma permissão financeira usada nos pedidos; mantém contagens e quantidades. */
export function financialVisibility<T extends object>(
  data: T,
  canRead: boolean,
): T & { financialAccess: boolean } {
  const redact = (value: unknown, context = ''): unknown => {
    if (Array.isArray(value))
      return value.map((item: unknown) => redact(item, context));
    if (
      !value ||
      typeof value !== 'object' ||
      Object.getPrototypeOf(value) !== Object.prototype
    )
      return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        key === 'orderTotalValue' || key === 'fixedTotal' || key === 'lineTotal'
          ? null
          : moneyKeys.has(key) || (key === 'value' && moneySeries.has(context))
            ? 0
            : redact(item, key),
      ]),
    );
  };
  return {
    ...(canRead ? data : (redact(data) as T)),
    financialAccess: canRead,
  };
}
