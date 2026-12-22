"use client";

import { outsourcingLanes, productionLanes } from "@expertex/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ban, GripVertical, Loader2 } from "lucide-react";
import Link from "next/link";
import { OrderEditButton } from "@/components/order-edit-button";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { DataState } from "@/components/data-state";
import { SearchableSelect } from "@/components/searchable-select";
import { OrderStatusSummary } from "@/components/order-status";
import { OrderItemsSummary } from "@/components/order-items-summary";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api, formatCurrency, formatDate } from "@/lib/api";
import { invalidateOrderViews } from "@/lib/order-views";
import type { Order } from "@/lib/types";
import { cn } from "@/lib/utils";

export function OutsourcingBoard({
  orders,
  administrative = false,
  canReceive = false,
  pending = false,
  onCancel,
}: {
  orders: Order[];
  administrative?: boolean;
  canReceive?: boolean;
  pending?: boolean;
  onCancel?: (order: Order) => void;
}) {
  const qc = useQueryClient();
  const router = useRouter();
  const [dragging, setDragging] = useState<Order | null>(null);
  const [overLane, setOverLane] = useState<string | null>(null);
  const [transferOrder, setTransferOrder] = useState<Order | null>(null);
  const [transferStatus, setTransferStatus] = useState("IN_PRODUCTION");
  const transfer = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api(`/orders/${id}/transfer-to-production`, {
        method: "POST",
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      toast.success("Ordem transferida para produção própria.");
      setTransferOrder(null);
      void invalidateOrderViews(qc);
    },
    onError: (error) => toast.error(error.message),
  });
  const receive = useMutation({
    mutationFn: (order: Order) =>
      api(
        `/orders/${order.id}/receive${order.categoryScope ? `?category=${order.categoryScope}` : ""}`,
        { method: "POST" },
      ),
    onSuccess: () => {
      toast.success("Recebimento registrado. A ordem permanece em Terceiros.");
      void invalidateOrderViews(qc);
    },
    onError: (error) => toast.error(error.message),
  });
  const preparation = useMutation({
    mutationFn: ({
      id,
      stage,
      category,
    }: {
      id: string;
      stage: string;
      category?: string;
    }) =>
      api(`/orders/${id}/outsourcing-stage`, {
        method: "POST",
        body: JSON.stringify({ stage, category }),
      }),
    onSuccess: () => {
      toast.success("Etapa atualizada.");
      void invalidateOrderViews(qc);
    },
    onError: (error) => toast.error(error.message),
  });
  const busy =
    pending || receive.isPending || preparation.isPending || transfer.isPending;
  const allowed = (order: Order): string[] =>
    order.materialHoldReason
      ? []
      : [
          ...(canReceive && order.outsourcingStage === "CUTTING"
            ? ["SENT"]
            : []),
          ...(canReceive && order.outsourcingStage === "SENT"
            ? ["CUTTING"]
            : []),
          ...(canReceive && order.outsourcingStage === "SENT"
            ? ["RECEIVED"]
            : []),
          ...(administrative &&
          order.financialAccess &&
          order.outsourcingStage !== "BILLED"
            ? ["BILLED"]
            : []),
        ];
  const move = (order: Order, stage: string) => {
    if (busy || !allowed(order).includes(stage)) return;
    if (stage === "RECEIVED") receive.mutate(order);
    else if (stage === "CUTTING" || stage === "SENT")
      preparation.mutate({
        id: order.id,
        stage,
        category: order.categoryScope,
      });
    else if (stage === "BILLED") {
      toast.info("Registre o faturamento dos itens para concluir esta etapa.");
      router.push(`/pedidos/${order.id}?origem=pcp`);
    }
  };
  if (!orders.length)
    return (
      <DataState
        type="empty"
        title="Nenhuma ordem terceirizada nesta visão"
        description="Marque a ordem como terceirizada no detalhe do pedido ou ajuste os filtros."
      />
    );
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Ordens inteiras executadas por terceiros. O faturamento pode ser
        registrado mesmo quando não há retorno à fábrica.
      </p>
      <div className="overflow-x-auto pb-4">
        <div className="grid min-w-[1200px] grid-cols-5 gap-3">
          {[...outsourcingLanes, ["MATERIAL_HOLD", "Falta de Material"]].map(
            ([stage, label]) => {
              const selected = orders.filter((order) =>
                order.materialHoldReason
                  ? stage === "MATERIAL_HOLD"
                  : order.outsourcingStage === stage,
              );
              const accepts =
                !!dragging && !busy && allowed(dragging).includes(stage);
              return (
                <section
                  key={stage}
                  onDragOver={(event) => {
                    if (accepts) event.preventDefault();
                    setOverLane(stage);
                  }}
                  onDragLeave={() => setOverLane(null)}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (dragging) move(dragging, stage);
                    setDragging(null);
                    setOverLane(null);
                  }}
                  className={cn(
                    "min-w-0 rounded-lg border border-transparent bg-muted/60 p-2 transition",
                    overLane === stage &&
                      accepts &&
                      "border-primary bg-primary/5 ring-2 ring-primary/20",
                  )}
                  aria-label={label}
                >
                  <header className="mb-2 flex items-center justify-between px-1 py-2">
                    <h2 className="text-xs font-semibold uppercase tracking-wider">
                      {label}
                    </h2>
                    <span className="rounded bg-card px-2 py-0.5 text-xs tabular">
                      {selected.length}
                    </span>
                  </header>
                  <div className="min-h-28 space-y-2">
                    {selected.map((order) => {
                      const details = order.items.find(
                        (item) => item.outsourcing,
                      )?.outsourcing;
                      const href = `/pedidos/${order.id}${administrative ? "?origem=pcp" : ""}`;
                      return (
                        <article
                          key={order.id}
                          draggable={!busy && allowed(order).length > 0}
                          onDragStart={(event) => {
                            event.dataTransfer.effectAllowed = "move";
                            event.dataTransfer.setData("text/plain", order.id);
                            setDragging(order);
                          }}
                          onDragEnd={() => {
                            setDragging(null);
                            setOverLane(null);
                          }}
                          className={cn(
                            "rounded-lg border bg-card p-3 shadow-card transition",
                            dragging?.id === order.id && "opacity-45",
                          )}
                        >
                          <div className="flex items-center gap-2">
                            <GripVertical
                              className={cn(
                                "size-4 shrink-0 text-muted-foreground",
                                allowed(order).length > 0
                                  ? "cursor-grab"
                                  : "opacity-40",
                              )}
                            />
                            <Link
                              href={href}
                              className="min-w-0 break-words font-mono text-xs font-bold text-primary"
                            >
                              OS #{order.number}
                            </Link>
                            {((receive.isPending &&
                              receive.variables?.id === order.id) ||
                              (preparation.isPending &&
                                preparation.variables?.id === order.id)) && (
                              <Loader2 className="ml-auto size-3 animate-spin" />
                            )}
                            {administrative && (
                              <div className="ml-auto">
                                <OrderEditButton order={order} compact />
                              </div>
                            )}
                          </div>
                          <p
                            className="mt-2 truncate text-xs font-semibold"
                            title={order.customer.name}
                          >
                            {order.customer.name}
                          </p>
                          <OrderItemsSummary order={order} className="mt-3" />
                          <p className="mt-3 break-words text-xs">
                            <span className="text-muted-foreground">
                              Terceiro:{" "}
                            </span>
                            {details?.thirdParty?.name ??
                              details?.supplier ??
                              "Não informado"}
                          </p>
                          <div className="mt-3">
                            <OrderStatusSummary order={order} />
                          </div>
                          <div className="mt-2 space-y-1 text-xs tabular-nums text-muted-foreground">
                            <p>Prazo: {formatDate(order.dueDate)}</p>
                            {order.outsourcingStage !== "CUTTING" && (
                              <p>
                                Enviado ao terceiro:{" "}
                                {details?.sentAt
                                  ? formatDate(details.sentAt)
                                  : "Data não registrada"}
                              </p>
                            )}
                            {details?.returnedAt && (
                              <p>Recebido: {formatDate(details.returnedAt)}</p>
                            )}
                          </div>
                          {administrative && order.financialAccess && (
                            <div className="mt-3 flex items-center justify-between border-t pt-2">
                              <span className="text-[10px] text-muted-foreground">
                                Valor da ordem
                              </span>
                              <span className="text-xs font-semibold tabular">
                                {order.totalValue === null &&
                                order.partialCategoryView
                                  ? "Total não rateado"
                                  : formatCurrency(order.totalValue ?? 0)}
                              </span>
                            </div>
                          )}
                          <div className="mt-3 flex items-center gap-2">
                            {allowed(order).length > 0 && (
                              <SearchableSelect
                                label={`Mover etapa da OS ${order.number}`}
                                disabled={busy}
                                className="sm:h-8 flex-1 px-2 text-xs"
                                value=""
                                placeholder="Mover para…"
                                searchPlaceholder="Pesquisar etapa…"
                                onValueChange={(next) => move(order, next)}
                                options={allowed(order).map((next) => ({
                                  value: next,
                                  label:
                                    outsourcingLanes.find(
                                      ([stage]) => stage === next,
                                    )?.[1] ?? next,
                                }))}
                              />
                            )}
                            {onCancel && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-8 text-destructive"
                                aria-label={`Cancelar OS ${order.number}`}
                                disabled={busy}
                                onClick={() => onCancel(order)}
                              >
                                <Ban className="size-3.5" />
                              </Button>
                            )}
                          </div>
                          {administrative &&
                            canReceive &&
                            !order.materialHoldReason && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="mt-2 h-auto min-h-8 w-full whitespace-normal py-2 text-xs"
                                disabled={busy}
                                onClick={() => {
                                  setTransferOrder(order);
                                  setTransferStatus(
                                    order.outsourcingStage === "RECEIVED" ||
                                      order.outsourcingStage === "BILLED"
                                      ? "COMPLETED"
                                      : "IN_PRODUCTION",
                                  );
                                }}
                              >
                                Transferir para produção própria
                              </Button>
                            )}
                        </article>
                      );
                    })}
                    {!selected.length && (
                      <div
                        className={cn(
                          "grid min-h-24 place-items-center rounded-md border border-dashed text-xs text-muted-foreground",
                          accepts && "border-primary/50 text-primary",
                        )}
                      >
                        <span>
                          {accepts
                            ? "Solte a ordem aqui"
                            : "Nenhuma ordem nesta etapa"}
                        </span>
                      </div>
                    )}
                  </div>
                </section>
              );
            },
          )}
        </div>
      </div>
      <Dialog
        open={!!transferOrder}
        onOpenChange={(open) => {
          if (!open && !transfer.isPending) setTransferOrder(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transferir para produção própria</DialogTitle>
            <DialogDescription>
              A OS #{transferOrder?.number} inteira será transferida para a
              produção própria, preservando os itens, valores, faturamento e
              histórico.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <p className="text-sm font-medium">Etapa de produção</p>
            <SearchableSelect
              label="Etapa de produção"
              value={transferStatus}
              onValueChange={setTransferStatus}
              disabled={transfer.isPending}
              options={productionLanes
                .filter(([stage]) =>
                  ["RELEASED", "IN_PRODUCTION", "COMPLETED"].includes(stage),
                )
                .map(([value, label]) => ({ value, label }))}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={transfer.isPending}
              onClick={() => setTransferOrder(null)}
            >
              Cancelar
            </Button>
            <Button
              disabled={transfer.isPending || !transferOrder}
              onClick={() => {
                if (transferOrder)
                  transfer.mutate({
                    id: transferOrder.id,
                    status: transferStatus,
                  });
              }}
            >
              {transfer.isPending && (
                <Loader2 className="mr-2 size-4 animate-spin" />
              )}
              Confirmar transferência
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
