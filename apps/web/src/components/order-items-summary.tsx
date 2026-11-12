import { formatDate, formatNumber } from "@/lib/api";
import type { Order } from "@/lib/types";
import { cn } from "@/lib/utils";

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
          OP mista · exibindo apenas os itens desta categoria. Ações afetam a OP
          inteira.
        </p>
      )}
      <p className="font-semibold tabular-nums">
        Qtd. total: {formatNumber(order.totalQuantity, 3)}{" "}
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
              {formatNumber(item.quantity, 3)}
              {item.product.unit ? ` ${item.product.unit}` : ""}
            </span>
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
