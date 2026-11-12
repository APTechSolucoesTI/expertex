import Link from "next/link";
import { OrderItemsSummary } from "@/components/order-items-summary";
import { OrderStatusSummary } from "@/components/order-status";
import { formatCurrency } from "@/lib/api";
import type { Order } from "@/lib/types";
import { cn } from "@/lib/utils";

function CalendarCard({
  order,
  administrative,
}: {
  order: Order;
  administrative: boolean;
}) {
  const border = order.items.some((item) => item.deadlineStatus === "OVERDUE")
    ? "border-l-red-500"
    : order.items.some((item) => item.deadlineStatus === "DUE_SOON")
      ? "border-l-amber-500"
      : "border-l-primary";
  return (
    <Link
      href={`/pedidos/${order.id}${administrative ? "?origem=pcp" : ""}`}
      data-calendar-order={order.id}
      className={cn(
        "block space-y-2 rounded-md border border-l-[3px] bg-background p-2 transition hover:bg-secondary/70",
        border,
        order.materialHoldReason &&
          "border-[var(--danger-text)] bg-[var(--danger-bg)] hover:bg-[var(--danger-bg)]",
      )}
    >
      <span className="font-mono text-xs font-bold text-primary">
        #{order.number}
      </span>
      <OrderStatusSummary order={order} />
      <p className="break-words text-xs font-medium">{order.customer.name}</p>
      <OrderItemsSummary order={order} showItemDates />
      {administrative && order.financialAccess && (
        <p className="border-t pt-2 text-right text-xs font-semibold tabular-nums">
          {order.totalValue === null && order.partialCategoryView
            ? "Total não rateado"
            : formatCurrency(order.totalValue ?? 0)}
        </p>
      )}
    </Link>
  );
}

export function OrderCalendarCards({
  orders,
  administrative = false,
}: {
  orders: Order[];
  administrative?: boolean;
}) {
  return (
    <div className="space-y-2">
      {orders.slice(0, 3).map((order) => (
        <CalendarCard
          key={order.id}
          order={order}
          administrative={administrative}
        />
      ))}
      {orders.length > 3 && (
        <details className="group">
          <summary className="min-h-11 cursor-pointer py-2 text-xs font-medium text-primary">
            Ver mais {orders.length - 3}{" "}
            {orders.length - 3 === 1 ? "pedido" : "pedidos"}
          </summary>
          <div className="space-y-2">
            {orders.slice(3).map((order) => (
              <CalendarCard
                key={order.id}
                order={order}
                administrative={administrative}
              />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
