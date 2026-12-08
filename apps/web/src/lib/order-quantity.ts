import type { Order } from "@/lib/types";
import { formatNumber } from "@/lib/api";

export function formatOrderQuantity(order: Pick<Order, "items">) {
  const totals = new Map<string, number>();
  for (const item of order.items) {
    const unit = item.unit ?? item.product.unit ?? "UN";
    totals.set(unit, (totals.get(unit) ?? 0) + item.quantity);
  }
  return [...totals]
    .map(
      ([unit, quantity]) =>
        `${formatNumber(quantity, 3)} ${unit === "M" ? "m" : unit}`,
    )
    .join(" · ");
}
