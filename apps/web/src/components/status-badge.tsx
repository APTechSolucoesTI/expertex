import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Clock3,
  Factory,
  Truck,
  XCircle,
} from "lucide-react";
import { getDomainLabel } from "@expertex/shared";
import { cn } from "@/lib/utils";
const map: Record<
  string,
  { label: string; className: string; icon: typeof Circle }
> = {
  MATERIAL_HOLD: {
    label: "Falta de material",
    className: "bg-[var(--danger-bg)] text-[var(--danger-text)]",
    icon: AlertTriangle,
  },
  WAITING: {
    label: "Aguardando",
    className: "bg-muted text-muted-foreground",
    icon: Clock3,
  },
  RELEASED: {
    label: "Liberado",
    className: "bg-[var(--info-bg)] text-[var(--info-text)]",
    icon: Circle,
  },
  IN_PRODUCTION: {
    label: "Em produção",
    className:
      "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300",
    icon: Factory,
  },
  OUTSOURCED: {
    label: "Terceirizado",
    className:
      "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
    icon: Truck,
  },
  CUTTING: {
    label: "Enviado para Corte",
    className: "bg-[var(--info-bg)] text-[var(--info-text)]",
    icon: Factory,
  },
  SENT: {
    label: "Enviado para Terceiro",
    className: "bg-[var(--info-bg)] text-[var(--info-text)]",
    icon: Truck,
  },
  RECEIVED: {
    label: "Recebido Novamente",
    className: "bg-[var(--success-bg)] text-[var(--success-text)]",
    icon: CheckCircle2,
  },
  COMPLETED: {
    label: "Finalizado",
    className: "bg-[var(--success-bg)] text-[var(--success-text)]",
    icon: CheckCircle2,
  },
  CANCELED: {
    label: "Cancelado",
    className: "bg-muted text-muted-foreground",
    icon: XCircle,
  },
  OVERDUE: {
    label: "Atrasado",
    className: "bg-[var(--danger-bg)] text-[var(--danger-text)]",
    icon: AlertTriangle,
  },
  DUE_SOON: {
    label: "Vencendo",
    className: "bg-[var(--warning-bg)] text-[var(--warning-text)]",
    icon: Clock3,
  },
  ON_TIME: {
    label: "No prazo",
    className: "bg-[var(--success-bg)] text-[var(--success-text)]",
    icon: CheckCircle2,
  },
  PENDING: {
    label: "Pendente",
    className: "bg-[var(--warning-bg)] text-[var(--warning-text)]",
    icon: Clock3,
  },
  PARTIAL: {
    label: "Parcial",
    className: "bg-[var(--info-bg)] text-[var(--info-text)]",
    icon: Circle,
  },
  BILLED: {
    label: "Faturado",
    className: "bg-[var(--success-bg)] text-[var(--success-text)]",
    icon: CheckCircle2,
  },
  COMPLETED_EARLY: {
    label: "Concluído antecipado",
    className: "bg-[var(--success-bg)] text-[var(--success-text)]",
    icon: CheckCircle2,
  },
  COMPLETED_ON_TIME: {
    label: "Concluído no prazo",
    className: "bg-[var(--success-bg)] text-[var(--success-text)]",
    icon: CheckCircle2,
  },
  COMPLETED_LATE: {
    label: "Concluído com atraso",
    className: "bg-[var(--danger-bg)] text-[var(--danger-text)]",
    icon: AlertTriangle,
  },
};
export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const item = map[status] ?? {
    label: status,
    className: "bg-muted text-muted-foreground",
    icon: Circle,
  };
  const Icon = item.icon;
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded px-2 text-[11px] font-semibold",
        item.className,
      )}
    >
      <Icon className="size-3" />
      {label ??
        (status === "CUTTING" ||
        status === "SENT" ||
        status === "RECEIVED" ||
        status === "MATERIAL_HOLD"
          ? item.label
          : getDomainLabel(status, item.label))}
    </span>
  );
}
