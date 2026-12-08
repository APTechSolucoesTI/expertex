"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Banknote,
  Ban,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Factory,
  FileDown,
  Loader2,
  MessageSquarePlus,
  PackageOpen,
  PencilLine,
  Play,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useState } from "react";
import { getItemTotal } from "@expertex/shared";
import { toast } from "sonner";
import { api, formatCurrency, formatDate, formatNumber } from "@/lib/api";
import { invalidateOrderViews } from "@/lib/order-views";
import { generateOrderPdf } from "@/lib/order-pdf";
import type { Order, OrderItem, User } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import { OrderEditButton } from "@/components/order-edit-button";
import { MaterialHoldButton } from "@/components/material-hold-button";
import { ItemStatusSummary } from "@/components/order-status";
import { DataState, LoadingState } from "@/components/data-state";
import { StatusBadge } from "@/components/status-badge";
import { ThirdPartyPicker } from "@/components/third-party-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const requestedFromPcp = searchParams.get("origem") === "pcp";
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["order", id],
    queryFn: () => api<Order>(`/orders/${id}`),
  });
  const userQuery = useQuery({
    queryKey: ["me"],
    queryFn: () => api<User>("/auth/me"),
  });
  const fromPcp =
    requestedFromPcp &&
    (userQuery.data?.permissions.includes("pcp:view") ?? false);
  const [billing, setBilling] = useState<OrderItem | null>(null);
  const [pricing, setPricing] = useState<OrderItem | null>(null);
  const [unitValue, setUnitValue] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [quantity, setQuantity] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [exportingPdf, setExportingPdf] = useState(false);
  const [outsourcingItem, setOutsourcingItem] = useState<OrderItem | null>(
    null,
  );
  const [thirdPartyId, setThirdPartyId] = useState("");
  const statusMutation = useMutation({
    mutationFn: ({
      item,
      status,
      thirdPartyId,
    }: {
      item: OrderItem;
      status: string;
      thirdPartyId?: string;
    }) =>
      api(
        status === "OUTSOURCED"
          ? `/orders/${id}/outsource`
          : `/orders/items/${item.id}/status`,
        {
          method: status === "OUTSOURCED" ? "POST" : "PATCH",
          body: JSON.stringify({ status, note, thirdPartyId }),
        },
      ),
    onSuccess: () => {
      toast.success("Produção atualizada e registrada no histórico.");
      setNote("");
      setOutsourcingItem(null);
      setThirdPartyId("");
      qc.invalidateQueries({ queryKey: ["order", id] });
      void invalidateOrderViews(qc);
    },
    onError: (error) => toast.error(error.message),
  });
  const billMutation = useMutation({
    mutationFn: () =>
      api(`/orders/items/${billing?.id}/billing`, {
        method: "POST",
        body: JSON.stringify({
          quantity: Number(quantity),
          amount: amount ? Number(amount) : undefined,
          note,
        }),
      }),
    onSuccess: () => {
      toast.success("Faturamento registrado.");
      setBilling(null);
      setQuantity("");
      setAmount("");
      setNote("");
      qc.invalidateQueries({ queryKey: ["order", id] });
      void invalidateOrderViews(qc);
    },
    onError: (error) => toast.error(error.message),
  });
  const financialMutation = useMutation({
    mutationFn: () =>
      api(`/orders/items/${pricing?.id}/financial`, {
        method: "PATCH",
        body: JSON.stringify({ unitValue: Number(unitValue) }),
      }),
    onSuccess: () => {
      toast.success("Valor unitário atualizado.");
      setPricing(null);
      setUnitValue("");
      qc.invalidateQueries({ queryKey: ["order", id] });
      void invalidateOrderViews(qc);
      qc.invalidateQueries({ queryKey: ["pcp"] });
    },
    onError: (error) => toast.error(error.message),
  });
  const cancelMutation = useMutation({
    mutationFn: () => api(`/orders/${id}/cancel`, { method: "POST" }),
    onSuccess: () => {
      toast.success("Ordem cancelada e histórico atualizado.");
      setCancelOpen(false);
      qc.invalidateQueries({ queryKey: ["order", id] });
      void invalidateOrderViews(qc);
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["pcp"] });
    },
    onError: (error) => toast.error(error.message),
  });
  if (query.isLoading) return <LoadingState rows={10} />;
  if (query.isError || !query.data)
    return (
      <DataState
        type="error"
        action={{ label: "Tentar novamente", onClick: () => query.refetch() }}
      />
    );
  const order = query.data;
  const canViewFinancial = fromPcp && order.financialAccess;
  const canChangeProduction =
    fromPcp &&
    (userQuery.data?.permissions.includes("orders:change_production") ?? false);
  const canCancel =
    fromPcp && (userQuery.data?.permissions.includes("orders:edit") ?? false);
  const canGeneratePdf =
    order.operationalStatus === "COMPLETED" &&
    (userQuery.data?.permissions.includes("orders:export") ?? false);
  const exportPdf = async () => {
    setExportingPdf(true);
    try {
      await generateOrderPdf(order, { includeFinancial: canViewFinancial });
      toast.success("PDF da ordem gerado.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Falha ao gerar o PDF.",
      );
    } finally {
      setExportingPdf(false);
    }
  };
  return (
    <>
      <PageHeader
        title={`OS #${order.number}`}
        description={order.customer.name}
        action={
          <div className="flex flex-wrap gap-2">
            <MaterialHoldButton order={order} />
            {fromPcp && <OrderEditButton order={order} />}
            {canChangeProduction &&
              !order.outsourced &&
              order.items.filter((item) => item.status !== "CANCELED").length >
                0 &&
              order.items
                .filter((item) => item.status !== "CANCELED")
                .every((item) =>
                  ["WAITING", "RELEASED", "IN_PRODUCTION"].includes(
                    item.status,
                  ),
                ) && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setOutsourcingItem(order.items[0]);
                    setThirdPartyId("");
                  }}
                  disabled={statusMutation.isPending}
                >
                  <Truck className="size-4" />
                  Terceirizar ordem inteira
                </Button>
              )}
            {canGeneratePdf && (
              <Button
                variant="outline"
                onClick={exportPdf}
                disabled={exportingPdf}
              >
                {exportingPdf ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <FileDown className="size-4" />
                )}
                Gerar PDF
              </Button>
            )}
            {canCancel && order.operationalStatus !== "CANCELED" && (
              <Button variant="destructive" onClick={() => setCancelOpen(true)}>
                <Ban className="size-4" /> Cancelar OS
              </Button>
            )}
            <Button variant="outline" asChild>
              <Link href={fromPcp ? "/pcp" : "/pedidos"}>
                <ArrowLeft className="size-4" />
                {fromPcp ? "Voltar ao PCP" : "Voltar"}
              </Link>
            </Button>
          </div>
        }
      />
      {order.materialHoldReason && (
        <div
          role="status"
          className="mb-5 rounded-lg border border-[var(--danger-text)] bg-[var(--danger-bg)] p-4 text-[var(--danger-text)]"
        >
          <p className="text-sm font-semibold">Parado por falta de material</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm">
            {order.materialHoldReason}
          </p>
        </div>
      )}
      <div
        className={`mb-5 grid gap-3 sm:grid-cols-2 ${canViewFinancial ? "xl:grid-cols-5" : "xl:grid-cols-3"}`}
      >
        <Summary
          label="Status"
          value={
            <StatusBadge
              status={
                order.operationalStatus === "CANCELED"
                  ? "CANCELED"
                  : order.outsourced
                    ? order.outsourcingStage
                    : order.boardStage
              }
            />
          }
          icon={Factory}
        />
        <Summary
          label="Prazo"
          value={formatDate(order.dueDate)}
          icon={CalendarDays}
        />
        <Summary
          label="Quantidade"
          value={`${formatNumber(order.totalQuantity, 1)} itens`}
          icon={PackageOpen}
        />
        {canViewFinancial && (
          <>
            <Summary
              label="Valor"
              value={formatCurrency(order.totalValue ?? 0)}
              icon={Banknote}
            />
            <Summary
              label="Faturamento"
              value={
                <StatusBadge
                  status={
                    (order.billedQuantity ?? 0) <= 0
                      ? "PENDING"
                      : (order.billedQuantity ?? 0) < order.totalQuantity
                        ? "PARTIAL"
                        : "BILLED"
                  }
                />
              }
              icon={CheckCircle2}
            />
          </>
        )}
      </div>
      {canViewFinancial && (
        <p className="mb-4 rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">
          {order.pricingMode === "ORDER_TOTAL"
            ? "Valor total definido no pedido, sem distribuição de preços entre os produtos."
            : "Valor do pedido composto pelos valores dos itens. Os totais distribuídos preservam todos os centavos."}
        </p>
      )}
      <Tabs defaultValue="summary">
        <TabsList className="mb-5 h-auto w-full justify-start overflow-x-auto rounded-lg border bg-card p-1">
          <TabsTrigger value="summary">Resumo</TabsTrigger>
          <TabsTrigger value="items">Itens</TabsTrigger>
          <TabsTrigger value="materials">Materiais</TabsTrigger>
          <TabsTrigger value="production">Produção</TabsTrigger>
          {canViewFinancial && (
            <TabsTrigger value="billing">Financeiro</TabsTrigger>
          )}
          <TabsTrigger value="history">Histórico</TabsTrigger>
          <TabsTrigger value="notes">Observações</TabsTrigger>
        </TabsList>
        <TabsContent value="summary">
          <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Andamento dos itens</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {order.items.map((item) => (
                  <ItemCard
                    key={item.id}
                    item={item}
                    parentLabel={
                      order.items.find(
                        (parent) => parent.id === item.parentItemId,
                      )?.product.description
                    }
                    pending={statusMutation.isPending}
                    onStatus={(status) =>
                      statusMutation.mutate({ item, status })
                    }
                    canChangeProduction={canChangeProduction}
                    canViewFinancial={canViewFinancial}
                    itemPricingEnabled={order.pricingMode !== "ORDER_TOTAL"}
                    onBill={() => {
                      setBilling(item);
                      setQuantity(
                        String(
                          Math.max(
                            0,
                            item.quantity - (item.billedQuantity ?? 0),
                          ),
                        ),
                      );
                    }}
                    onFinancial={() => {
                      setPricing(item);
                      setUnitValue(String(item.unitValue ?? 0));
                    }}
                  />
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Datas importantes</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <DateLine label="Liberação" value={order.releaseDate} />
                <DateLine label="Prazo da ordem" value={order.dueDate} />
                {order.completedAt ? (
                  <DateLine
                    label="Finalização da OP"
                    value={order.completedAt}
                  />
                ) : order.operationalStatus === "COMPLETED" ? (
                  <p className="text-xs text-muted-foreground">
                    Finalização da OP com data não registrada no histórico.
                  </p>
                ) : null}
                {order.items.some((i) => i.productionStart) && (
                  <DateLine
                    label="Início da produção"
                    value={
                      order.items.find((i) => i.productionStart)!
                        .productionStart!
                    }
                  />
                )}
                <div className="rounded-lg bg-muted p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Responsabilidade
                  </p>
                  <p className="mt-2">
                    {order.items.some((i) => i.outsourced)
                      ? "Possui item terceirizado"
                      : "Produção interna"}
                  </p>
                  {order.items
                    .filter((item) => item.outsourcing?.thirdParty)
                    .map((item) => (
                      <p
                        key={item.id}
                        className="mt-1 text-xs text-muted-foreground"
                      >
                        {item.product.description}:{" "}
                        {item.outsourcing?.thirdParty?.code} ·{" "}
                        {item.outsourcing?.thirdParty?.name}
                      </p>
                    ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
        <TabsContent value="items">
          <Card>
            <CardContent className="divide-y p-0">
              {order.items.map((item) => (
                <div
                  key={item.id}
                  className="grid gap-3 p-4 sm:grid-cols-[1fr_auto_auto]"
                >
                  <div>
                    <p className="text-sm font-semibold">
                      {item.product.description}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                      {item.product.sku} · {item.product.category}
                    </p>
                  </div>
                  <span className="text-sm tabular">
                    {formatNumber(item.quantity, 3)}{" "}
                    {item.unit ?? item.product.unit ?? "UN"}
                    {canViewFinancial &&
                      order.pricingMode !== "ORDER_TOTAL" &&
                      ` · valor do item ${formatCurrency(getItemTotal(item))}`}
                  </span>
                  <StatusBadge status={item.status} />
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="materials">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Tecidos e materiais consumidos
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {order.items.flatMap((item) =>
                item.materials.map((link) => (
                  <div
                    key={`${item.id}-${link.material.id}`}
                    className="flex items-center justify-between rounded-lg border p-3"
                  >
                    <div>
                      <p className="text-sm font-semibold">
                        {link.material.code} — {link.material.description}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {item.product.description}
                      </p>
                    </div>
                    <span className="text-sm font-semibold tabular">
                      {formatNumber(link.quantity, 2)} {link.unit}
                    </span>
                  </div>
                )),
              )}
              {!order.items.some((item) => item.materials.length) && (
                <DataState
                  type="empty"
                  title="Nenhum material associado"
                  description="Edite os itens para registrar tecidos, trilhos e componentes."
                />
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="production">
          <div className="space-y-3">
            {order.items.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                pending={statusMutation.isPending}
                onStatus={(status) => statusMutation.mutate({ item, status })}
                canChangeProduction={canChangeProduction}
                canViewFinancial={canViewFinancial}
                itemPricingEnabled={order.pricingMode !== "ORDER_TOTAL"}
                onBill={() => {
                  setBilling(item);
                  setQuantity(
                    String(
                      Math.max(0, item.quantity - (item.billedQuantity ?? 0)),
                    ),
                  );
                }}
                onFinancial={() => {
                  setPricing(item);
                  setUnitValue(String(item.unitValue ?? 0));
                }}
              />
            ))}
          </div>
        </TabsContent>
        {canViewFinancial && (
          <TabsContent value="billing">
            <Card>
              <CardContent className="divide-y p-0">
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center gap-3 p-4"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {item.product.description}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatNumber(item.billedQuantity ?? 0, 1)} de{" "}
                        {formatNumber(item.quantity, 1)} faturados
                      </p>
                    </div>
                    <StatusBadge status={item.billingStatus ?? "PENDING"} />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setBilling(item);
                        setQuantity(
                          String(
                            Math.max(
                              0,
                              item.quantity - (item.billedQuantity ?? 0),
                            ),
                          ),
                        );
                      }}
                      disabled={
                        billMutation.isPending ||
                        item.billingStatus === "BILLED" ||
                        item.status === "CANCELED"
                      }
                    >
                      <Banknote className="size-4" />
                      Registrar
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>
        )}
        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Linha do tempo da produção
              </CardTitle>
            </CardHeader>
            <CardContent>
              {order.items
                .flatMap((item) =>
                  (item.events ?? []).map((event) => ({
                    ...event,
                    product: item.product.description,
                  })),
                )
                .sort(
                  (a, b) =>
                    new Date(b.occurredAt).getTime() -
                    new Date(a.occurredAt).getTime(),
                )
                .map((event, index) => (
                  <div
                    key={event.id}
                    className="relative flex gap-4 pb-6 last:pb-0"
                  >
                    <div className="relative z-10 mt-1 grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-secondary-foreground">
                      <Clock3 className="size-3.5" />
                    </div>
                    {index < order.items.length && (
                      <div className="absolute left-3.5 top-8 h-[calc(100%-1.5rem)] border-l" />
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={event.newStatus} />
                        <span className="text-xs text-muted-foreground">
                          {formatDate(event.occurredAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-medium">
                        {event.product}
                      </p>
                      {event.note && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {event.note}
                        </p>
                      )}
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        por {event.user?.name ?? "Sistema"}
                      </p>
                    </div>
                  </div>
                ))}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="notes">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <MessageSquarePlus className="size-4" />
                Observações da ordem
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                {order.notes || "Nenhuma observação registrada."}
              </p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      <Dialog
        open={!!outsourcingItem}
        onOpenChange={(open) => !open && setOutsourcingItem(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Terceirizar produção</DialogTitle>
            <DialogDescription>
              Escolha o terceiro responsável pela ordem inteira. Todos os itens
              ativos sairão da produção interna e aparecerão na aba Terceiros. O
              prazo será mantido na agenda.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Terceiro responsável</Label>
            <ThirdPartyPicker
              value={thirdPartyId}
              onChange={setThirdPartyId}
              initial={outsourcingItem?.outsourcing?.thirdParty ?? null}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOutsourcingItem(null)}>
              Cancelar
            </Button>
            <Button
              disabled={!thirdPartyId || statusMutation.isPending}
              onClick={() =>
                outsourcingItem &&
                statusMutation.mutate({
                  item: outsourcingItem,
                  status: "OUTSOURCED",
                  thirdPartyId,
                })
              }
            >
              {statusMutation.isPending && (
                <Loader2 className="size-4 animate-spin" />
              )}
              Confirmar terceirização
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!billing}
        onOpenChange={(open) => !open && setBilling(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar faturamento</DialogTitle>
            <DialogDescription>
              {billing?.product.description} · já faturado{" "}
              {formatNumber(billing?.billedQuantity ?? 0, 1)} de{" "}
              {formatNumber(billing?.quantity ?? 0, 1)}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Quantidade">
              <Input
                type="number"
                min="0.001"
                max={
                  billing ? billing.quantity - (billing.billedQuantity ?? 0) : 0
                }
                aria-label="Quantidade a faturar"
                step="0.001"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </Field>
            <Field label="Valor (opcional)">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Observação">
                <Textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </Field>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBilling(null)}>
              Cancelar
            </Button>
            <Button
              disabled={
                billMutation.isPending ||
                !quantity ||
                !Number.isFinite(Number(quantity)) ||
                Number(quantity) <= 0 ||
                Number(quantity) >
                  (billing
                    ? billing.quantity - (billing.billedQuantity ?? 0)
                    : 0)
              }
              onClick={() => billMutation.mutate()}
            >
              {billMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Banknote className="size-4" />
              )}
              Registrar faturamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!pricing}
        onOpenChange={(open) => !open && setPricing(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Definir valor do item</DialogTitle>
            <DialogDescription>
              {pricing?.product.description}. Essa informação fica restrita ao
              administrativo e financeiro.
            </DialogDescription>
          </DialogHeader>
          <Field label="Valor unitário">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={unitValue}
              onChange={(event) => setUnitValue(event.target.value)}
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPricing(null)}>
              Cancelar
            </Button>
            <Button
              disabled={financialMutation.isPending || unitValue === ""}
              onClick={() => financialMutation.mutate()}
            >
              {financialMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Banknote className="size-4" />
              )}
              Salvar valor
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancelar a OS #{order.number}?</DialogTitle>
            <DialogDescription>
              Todos os itens ativos serão cancelados e a ação ficará registrada
              no histórico. A ordem não será excluída.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>
              Voltar
            </Button>
            <Button
              variant="destructive"
              disabled={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate()}
            >
              {cancelMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Ban className="size-4" />
              )}
              Confirmar cancelamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
function Summary({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  icon: typeof Factory;
}) {
  return (
    <Card className="shadow-card">
      <CardContent className="flex items-center gap-3 p-4">
        <div className="grid size-9 place-items-center rounded-lg bg-secondary text-secondary-foreground">
          <Icon className="size-4" />
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {label}
          </p>
          <div className="mt-1 text-sm font-semibold">{value}</div>
        </div>
      </CardContent>
    </Card>
  );
}
function ItemCard({
  item,
  parentLabel,
  pending,
  onStatus,
  onBill,
  onFinancial,
  canChangeProduction,
  canViewFinancial,
  itemPricingEnabled = true,
}: {
  item: OrderItem;
  parentLabel?: string;
  pending: boolean;
  onStatus: (status: string) => void;
  onBill: () => void;
  onFinancial: () => void;
  canChangeProduction: boolean;
  canViewFinancial: boolean;
  itemPricingEnabled?: boolean;
}) {
  const action =
    item.status === "WAITING"
      ? { label: "Liberar produção", status: "RELEASED", icon: Play }
      : item.status === "RELEASED"
        ? { label: "Iniciar produção", status: "IN_PRODUCTION", icon: Play }
        : item.status === "IN_PRODUCTION" || item.status === "OUTSOURCED"
          ? {
              label: item.outsourced
                ? "Registrar recebimento do item"
                : "Finalizar produção",
              status: "COMPLETED",
              icon: CheckCircle2,
            }
          : null;
  return (
    <div className="rounded-lg border p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{item.product.description}</p>
          {parentLabel && (
            <p className="mt-1 text-xs text-muted-foreground">
              Vinculado a {parentLabel}
            </p>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            {formatNumber(item.quantity, 3)}{" "}
            {item.unit ?? item.product.unit ?? "UN"} · prazo{" "}
            {formatDate(item.dueDate)}
          </p>
        </div>
        <ItemStatusSummary item={item} />
      </div>
      {canViewFinancial && itemPricingEnabled && (
        <p className="mt-2 text-sm font-semibold tabular-nums">
          Valor do item: {formatCurrency(getItemTotal(item))}
        </p>
      )}
      {item.outsourced && (
        <p className="mt-3 text-xs text-muted-foreground">
          Terceiro:{" "}
          {item.outsourcing?.thirdParty?.name ??
            item.outsourcing?.supplier ??
            "Não informado"}
          . Acompanhamento na aba Terceiros.
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {action && canChangeProduction && (
          <Button
            size="sm"
            onClick={() =>
              confirm(
                `${action.label}? A alteração ficará registrada no histórico.`,
              ) && onStatus(action.status)
            }
            disabled={pending}
          >
            <action.icon className="size-4" />
            {action.label}
          </Button>
        )}
        {canViewFinancial && (
          <>
            {itemPricingEnabled && (
              <Button size="sm" variant="outline" onClick={onFinancial}>
                <PencilLine className="size-4" />
                Definir valor
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={onBill}
              disabled={item.billingStatus === "BILLED"}
            >
              <Banknote className="size-4" />
              Faturar
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
function DateLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b pb-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular">{formatDate(value)}</span>
    </div>
  );
}
function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
    </div>
  );
}
