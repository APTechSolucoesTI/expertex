import type { Prisma, ProductCategory, MaterialUsage } from '@prisma/client';

export function materialUsageFilter(
  usage?: MaterialUsage,
  category?: ProductCategory,
): Prisma.MaterialWhereInput {
  if (category) return { usage: { in: ['COMMON', category] } };
  return usage ? { usage } : {};
}
export function compatibleMaterialUsage(
  usage: MaterialUsage,
  category: ProductCategory,
) {
  return usage === 'COMMON' || usage === category;
}
