export type CapacityPoint = {
  date: string;
  endDate: string;
  capacity: number;
  planned: number;
  produced: number;
  excess: number;
  exception: boolean;
};

export const productionDay = (date: Date) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);

// Quantidades são atribuídas integralmente ao prazo e à conclusão do item.
// Não há rateio fictício por duração nem uso de faturamento como produção.
export function buildCapacitySeries(input: {
  from: string;
  to: string;
  plan: { capacity: number; workingDays: number[] };
  exceptions: Array<{ date: string; capacity: number }>;
  items: Array<{
    dueDate: string;
    completedDate: string | null;
    quantity: number;
  }>;
}) {
  const dates = new Map<string, CapacityPoint>();
  const overrides = new Map(
    input.exceptions.map((row) => [row.date, row.capacity]),
  );
  const cursor = new Date(`${input.from}T00:00:00Z`);
  const end = new Date(`${input.to}T00:00:00Z`);
  while (cursor <= end) {
    const day = cursor.toISOString().slice(0, 10);
    dates.set(day, {
      date: day,
      endDate: day,
      capacity:
        overrides.get(day) ??
        (input.plan.workingDays.includes(cursor.getUTCDay())
          ? input.plan.capacity
          : 0),
      planned: 0,
      produced: 0,
      excess: 0,
      exception: overrides.has(day),
    });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  for (const item of input.items) {
    const planned = dates.get(item.dueDate);
    if (planned) planned.planned += item.quantity;
    const produced = item.completedDate
      ? dates.get(item.completedDate)
      : undefined;
    if (produced) produced.produced += item.quantity;
  }
  const daily = [...dates.values()];
  for (const row of daily) row.excess = Math.max(0, row.planned - row.capacity);
  const summary = {
    capacity: daily.reduce((sum, row) => sum + row.capacity, 0),
    planned: daily.reduce((sum, row) => sum + row.planned, 0),
    produced: daily.reduce((sum, row) => sum + row.produced, 0),
    overloadedDays: daily.filter((row) => row.excess > 0).length,
    excess: daily.reduce((sum, row) => sum + row.excess, 0),
    exceptionDays: daily.filter((row) => row.exception).length,
  };
  const grouping =
    daily.length > 370 ? 'month' : daily.length > 62 ? 'week' : 'day';
  const groups = new Map<string, CapacityPoint>();
  for (const row of daily) {
    const monday = new Date(`${row.date}T00:00:00Z`);
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    const key =
      grouping === 'month'
        ? row.date.slice(0, 7)
        : grouping === 'week'
          ? monday.toISOString().slice(0, 10)
          : row.date;
    const group = groups.get(key);
    if (group) {
      group.endDate = row.date;
      group.capacity += row.capacity;
      group.planned += row.planned;
      group.produced += row.produced;
      group.excess += row.excess;
      group.exception ||= row.exception;
    } else groups.set(key, { ...row });
  }
  return { daily, points: [...groups.values()], grouping, summary };
}
