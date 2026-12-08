import { formatDate, formatNumber } from "@/lib/api";
import type { Order } from "@/lib/types";
import { cn } from "@/lib/utils";
import { formatOrderQuantity } from "@/lib/order-quantity";
import { StatusBadge } from "@/components/status-badge";

export function OrderItemsSummary({
  order,
  className,
  showItemDates = false,
}: {
  order: Order;
  className?: string;
  showItemDates?: boolean;
}) {
  return (
    <div
      className={cn("space-y-2 text-xs", className)}
      data-order-items={order.id}
    >
      {order.partialCategoryView && (
        <p className="text-xs text-muted-foreground">
          OP mista · andamento desta categoria.
        </p>
      )}
      <p className="font-semibold tabular-nums">
        Qtd. total: {formatOrderQuantity(order)}{" "}
        <span className="font-normal text-muted-foreground">
          · {order.items.length} {order.items.length === 1 ? "item" : "itens"}
        </span>
      </p>
      <ul className="space-y-1.5" aria-label={`Itens da OS ${order.number}`}>
        {order.items.map((item) => (
          <li
            key={item.id}
            className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-0.5"
          >
            <span
              className="break-words text-muted-foreground"
              title={item.product.description}
            >
              {item.product.description}
              {item.status === "CANCELED" && " (cancelado)"}
            </span>
            <span
              className="whitespace-nowrap font-semibold tabular-nums"
              aria-label={`Quantidade: ${formatNumber(item.quantity, 3)}`}
            >
              {formatNumber(item.quantity, 3)}{" "}
              {item.unit ?? item.product.unit ?? "UN"}
            </span>
            {order.items.some((row) => row.product.category === "HARDWARE") && (
              <span className="col-span-2 flex flex-wrap items-center gap-1">
                <StatusBadge status={item.boardStage} />
                {item.parentItemId && (
                  <span className="text-muted-foreground">
                    {order.items.some((row) => row.id === item.parentItemId)
                      ? `Vinculado ao item ${order.items.findIndex((row) => row.id === item.parentItemId) + 1}`
                      : "Vinculado à cortina/persiana"}
                  </span>
                )}
              </span>
            )}
            {showItemDates &&
              item.dueDate.slice(0, 10) !== order.dueDate.slice(0, 10) && (
                <span className="col-span-2 text-muted-foreground">
                  Prazo do item: {formatDate(item.dueDate)}
                </span>
              )}
          </li>
        ))}
      </ul>
    </div>
  );
}
