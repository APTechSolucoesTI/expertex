export function categoryView<T extends { product: { category: string } }>(
  items: T[],
  category?: string,
): T[] {
  return category
    ? items.filter((item) => item.product.category === category)
    : items;
}
