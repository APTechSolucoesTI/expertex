"use client";

import { productionLanes } from "@expertex/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRightLeft, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { SearchableSelect } from "@/components/searchable-select";
import { ThirdPartyPicker } from "@/components/third-party-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { api } from "@/lib/api";
import { invalidateOrderViews } from "@/lib/order-views";
import type { Order } from "@/lib/types";

function canTransfer(order: Order) {
  const active = order.items.filter((item) => item.status !== "CANCELED");
  return (
    !order.materialHoldReason &&
    !order.archivedAt &&
    active.length > 0 &&
    (order.outsourced
      ? active.some((item) => item.outsourced)
      : active.every((item) =>
          ["WAITING", "RELEASED", "IN_PRODUCTION"].includes(item.status),
        ))
  );
}

export function OrderTransferButton({
  order,
  compact = false,
  disabled = false,
}: {
  order: Order;
  compact?: boolean;
  disabled?: boolean;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState("");
  const detail = useQuery({
    queryKey: ["order", order.id],
    queryFn: () => api<Order>(`/orders/${order.id}`),
    enabled: open && !!order.partialCategoryView,
  });
  const toProduction = order.outsourced;
  const destination = toProduction ? "produção própria" : "terceiros";
  const title = `Transferir para ${destination}`;
  const fullOrder = order.partialCategoryView ? detail.data : order;
  const eligible =
    !!fullOrder &&
    fullOrder.outsourced === toProduction &&
    canTransfer(fullOrder);
  const defaultStatus =
    (fullOrder ?? order).outsourcingStage === "RECEIVED" ||
    (fullOrder ?? order).outsourcingStage === "BILLED"
      ? "COMPLETED"
      : "IN_PRODUCTION";
  const value = selection || (toProduction ? defaultStatus : "");
  const transfer = useMutation({
    mutationFn: () =>
      api(
        `/orders/${order.id}/${toProduction ? "transfer-to-production" : "outsource"}`,
        {
          method: "POST",
          body: JSON.stringify(
            toProduction ? { status: value } : { thirdPartyId: value },
          ),
        },
      ),
    onSuccess: () => {
      toast.success(`Ordem transferida para ${destination}.`);
      setOpen(false);
      void invalidateOrderViews(qc);
    },
    onError: (error) => toast.error(error.message),
  });
  if (!canTransfer(order)) return null;
  const loading = !!order.partialCategoryView && detail.isFetching;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (transfer.isPending) return;
        if (next) {
          setSelection("");
          transfer.reset();
        }
        setOpen(next);
      }}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <DialogTrigger asChild>
            <Button
              variant={compact ? "ghost" : "outline"}
              size={compact ? "icon" : "default"}
              className={compact ? "size-11 shrink-0 sm:size-8" : undefined}
              disabled={disabled}
              aria-label={`${title} — OP ${order.number}`}
            >
              <ArrowRightLeft className="size-4" />
              {!compact && "Transferir"}
            </Button>
          </DialogTrigger>
        </TooltipTrigger>
        <TooltipContent>{title}</TooltipContent>
      </Tooltip>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            A OS #{order.number} inteira será transferida para {destination},
            preservando itens, valores, faturamento, prazos e histórico.
          </DialogDescription>
        </DialogHeader>
        {loading ? (
          <p role="status" className="text-sm text-muted-foreground">
            Verificando a ordem inteira…
          </p>
        ) : !eligible ? (
          <p role="alert" className="text-sm text-destructive">
            {detail.isError
              ? "Não foi possível consultar a ordem. Tente novamente."
              : "A ordem inteira não está apta para esta transferência."}
          </p>
        ) : (
          <div className="space-y-2">
            <p className="text-sm font-medium">
              {toProduction ? "Etapa de produção" : "Terceiro responsável"}
            </p>
            {toProduction ? (
              <SearchableSelect
                label="Etapa de produção"
                value={value}
                onValueChange={setSelection}
                disabled={transfer.isPending}
                options={productionLanes
                  .filter(([stage]) =>
                    ["RELEASED", "IN_PRODUCTION", "COMPLETED"].includes(stage),
                  )
                  .map(([value, label]) => ({ value, label }))}
              />
            ) : (
              <ThirdPartyPicker
                value={value}
                onChange={setSelection}
                disabled={transfer.isPending}
              />
            )}
          </div>
        )}
        <DialogFooter>
          <Button
            variant="outline"
            disabled={transfer.isPending}
            onClick={() => setOpen(false)}
          >
            Cancelar
          </Button>
          <Button
            disabled={
              disabled || loading || !eligible || !value || transfer.isPending
            }
            onClick={() => transfer.mutate()}
          >
            {transfer.isPending && <Loader2 className="size-4 animate-spin" />}
            Confirmar transferência
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
