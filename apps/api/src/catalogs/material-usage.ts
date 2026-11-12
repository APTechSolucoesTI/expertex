import type { Prisma, ProductCategory, MaterialUsage } from '@prisma/client';

export function materialUsageFilter(
  usage?: MaterialUsage,
  category?: ProductCategory,
): Prisma.MaterialWhereInput {
  if (category)
    return category === 'CURTAIN' || category === 'BLIND'
      ? { usage: { in: ['COMMON', category] } }
      : { usage: 'COMMON' };
  return usage ? { usage } : {};
}
export function compatibleMaterialUsage(
  usage: MaterialUsage,
  category: ProductCategory,
) {
  return usage === 'COMMON' || usage === category;
}
