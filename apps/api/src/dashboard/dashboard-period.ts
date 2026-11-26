import { z } from 'zod';
import type { Prisma } from '@prisma/client';

export const dashboardPeriodSchema = z
  .object({
    from: z.string().date().optional(),
    to: z.string().date().optional(),
    dateField: z.enum(['due', 'completion']).optional(),
  })
  .passthrough()
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    message: 'A data inicial deve ser menor ou igual à data final.',
  });

export function dashboardPeriodWhere(
  from: string,
  to: string,
  dateField = 'due',
): Prisma.OrderItemWhereInput {
  if (dateField === 'completion')
    return {
      status: { not: 'CANCELED' },
      order: {
        completedAt: {
          gte: new Date(`${from}T00:00:00-03:00`),
          lte: new Date(`${to}T23:59:59.999-03:00`),
        },
      },
    };
  const range = {
    gte: new Date(`${from}T00:00:00Z`),
    lte: new Date(`${to}T00:00:00Z`),
  };
  return {
    OR: [{ dueDate: range }, { dueDate: null, order: { dueDate: range } }],
  };
}
