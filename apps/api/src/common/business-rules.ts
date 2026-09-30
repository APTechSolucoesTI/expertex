import type { OperationalStatus } from '@expertex/shared';
const atMidnight = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());
export const dateOnlyInLocalTime = (date: Date) =>
  new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
export function businessDaysBetween(start: Date, end: Date): number {
  const direction = start <= end ? 1 : -1;
  const cursor = atMidnight(start);
  const target = atMidnight(end);
  let days = 0;
  while (cursor.getTime() !== target.getTime()) {
    cursor.setDate(cursor.getDate() + direction);
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) days += direction;
  }
  return days;
}
export function deadlineStatus(
  dueDate: Date,
  completedAt?: Date | null,
  now = new Date(),
) {
  const delta = businessDaysBetween(dueDate, completedAt ?? now);
  if (completedAt)
    return delta < 0
      ? 'COMPLETED_EARLY'
      : delta === 0
        ? 'COMPLETED_ON_TIME'
        : 'COMPLETED_LATE';
  if (delta > 0) return 'OVERDUE';
  return businessDaysBetween(now, dueDate) <= 2 ? 'DUE_SOON' : 'ON_TIME';
}
export function delayBusinessDays(
  dueDate: Date,
  completedAt?: Date | null,
  now = new Date(),
) {
  return Math.max(0, businessDaysBetween(dueDate, completedAt ?? now));
}
export function billingStatus(quantity: number, billed: number) {
  return billed <= 0 ? 'PENDING' : billed < quantity ? 'PARTIAL' : 'BILLED';
}
export function aggregateOrderStatus(
  statuses: OperationalStatus[],
): OperationalStatus {
  if (!statuses.length) return 'WAITING';
  if (statuses.every((s) => s === 'CANCELED')) return 'CANCELED';
  if (statuses.every((s) => s === 'COMPLETED' || s === 'CANCELED'))
    return 'COMPLETED';
  if (statuses.some((s) => s === 'IN_PRODUCTION')) return 'IN_PRODUCTION';
  if (statuses.some((s) => s === 'OUTSOURCED')) return 'OUTSOURCED';
  if (statuses.some((s) => s === 'RELEASED')) return 'RELEASED';
  return 'WAITING';
}
