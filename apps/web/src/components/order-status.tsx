import { getDomainLabel } from "@expertex/shared";
import type { Order, OrderItem } from "@/lib/types";
import { StatusBadge } from "@/components/status-badge";

const deadlinePriority = [
  "OVERDUE",
  "DUE_SOON",
  "COMPLETED_LATE",
  "ON_TIME",
  "COMPLETED_ON_TIME",
  "COMPLETED_EARLY",
] as const;

export function DeadlineIndicator({
  status,
  delayBusinessDays,
  count,
  compact = false,
}: {
  status: string;
  delayBusinessDays: number;
  count?: number;
  compact?: boolean;
}) {
  if (status === "CANCELED") return null;
  const shortLabel: Record<string, string> = {
    COMPLETED_EARLY: "Antecipado",
    COMPLETED_ON_TIME: "No prazo",
    COMPLETED_LATE: "Fora do prazo",
  };
  const label = compact
    ? (shortLabel[status] ?? getDomainLabel(status))
    : getDomainLabel(status);
  const days = Math.max(0, delayBusinessDays);
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-1.5">
      <StatusBadge
        status={status}
        label={`${label}${count && count > 1 ? ` (${count})` : ""}`}
      />
      {days > 0 && (status === "OVERDUE" || status === "COMPLETED_LATE") && (
        <span className="text-[11px] font-semibold tabular-nums text-[var(--danger-text)]">
          {count && count > 1 ? "Até " : ""}
          {days} {days === 1 ? "dia útil" : "dias úteis"}{" "}
          {status === "OVERDUE" ? "em atraso" : "após o prazo"}
        </span>
      )}
    </span>
  );
}

export function ItemStatusSummary({
  item,
  compact = false,
}: {
  item: OrderItem;
  compact?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
      <StatusBadge
        status={
          item.outsourced
            ? item.boardStage === "BILLED"
              ? "BILLED"
              : item.status === "COMPLETED"
                ? "RECEIVED"
                : item.status === "CANCELED"
                  ? "CANCELED"
                  : item.outsourcing?.stage === "CUTTING"
                    ? "CUTTING"
                    : "SENT"
            : item.boardStage
        }
      />
      <DeadlineIndicator
        status={item.deadlineStatus}
        delayBusinessDays={item.delayBusinessDays}
        compact={compact}
      />
    </div>
  );
}

export function OrderStatusSummary({ order }: { order: Order }) {
  const groups = new Map<string, { count: number; maxDelay: number }>();
  for (const item of order.items) {
    if (item.status === "CANCELED" || item.deadlineStatus === "CANCELED")
      continue;
    const current = groups.get(item.deadlineStatus) ?? {
      count: 0,
      maxDelay: 0,
    };
    groups.set(item.deadlineStatus, {
      count: current.count + 1,
      maxDelay: Math.max(current.maxDelay, item.delayBusinessDays),
    });
  }
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
      {order.materialHoldReason && order.operationalStatus !== "CANCELED" && (
        <div className="w-full space-y-1 rounded-md bg-[var(--danger-bg)] p-2 text-[var(--danger-text)]">
          <StatusBadge status="MATERIAL_HOLD" />
          <p className="whitespace-pre-wrap break-words text-xs">
            {order.materialHoldReason}
          </p>
        </div>
      )}
      <StatusBadge
        status={
          order.outsourced && order.operationalStatus !== "CANCELED"
            ? order.outsourcingStage
            : order.boardStage
        }
      />
      {order.partialCategoryView &&
        order.overallStatus &&
        order.overallStatus !== order.operationalStatus && (
          <span className="text-xs text-muted-foreground">
            OP geral: {getDomainLabel(order.overallStatus)}
          </span>
        )}
      {deadlinePriority
        .filter((status) => groups.has(status))
        .map((status) => {
          const group = groups.get(status)!;
          return (
            <DeadlineIndicator
              key={status}
              status={status}
              count={group.count}
              delayBusinessDays={group.maxDelay}
            />
          );
        })}
    </div>
  );
}
