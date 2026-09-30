"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Banknote,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Factory,
  Loader2,
  MessageSquarePlus,
  PackageOpen,
  Play,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, formatCurrency, formatDate, formatNumber } from "@/lib/api";
import type { Order, OrderItem } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import { DataState, LoadingState } from "@/components/data-state";
import { StatusBadge } from "@/components/status-badge";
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
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["order", id],
    queryFn: () => api<Order>(`/orders/${id}`),
  });
  const [billing, setBilling] = useState<OrderItem | null>(null);
  const [quantity, setQuantity] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const statusMutation = useMutation({
    mutationFn: ({ item, status }: { item: OrderItem; status: string }) =>
      api(`/orders/items/${item.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, note }),
      }),
    onSuccess: () => {
      toast.success("Produção atualizada e registrada no histórico.");
      setNote("");
      qc.invalidateQueries({ queryKey: ["order", id] });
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
  return (
    <>
      <PageHeader
        title={`OS #${order.number}`}
        description={order.customer.name}
        action={
          <Button variant="outline" asChild>
            <Link href="/pedidos">
              <ArrowLeft className="size-4" />
              Voltar
            </Link>
          </Button>
        }
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Summary
          label="Status"
          value={<StatusBadge status={order.operationalStatus} />}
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
        <Summary
          label="Valor"
          value={formatCurrency(order.totalValue)}
          icon={Banknote}
        />
        <Summary
          label="Faturamento"
          value={
            <StatusBadge
              status={
                order.billedQuantity <= 0
                  ? "PENDING"
                  : order.billedQuantity < order.totalQuantity
                    ? "PARTIAL"
                    : "BILLED"
              }
            />
          }
          icon={CheckCircle2}
        />
      </div>
      <Tabs defaultValue="summary">
        <TabsList className="mb-5 h-auto w-full justify-start overflow-x-auto rounded-lg border bg-card p-1">
          <TabsTrigger value="summary">Resumo</TabsTrigger>
          <TabsTrigger value="items">Itens</TabsTrigger>
          <TabsTrigger value="materials">Materiais</TabsTrigger>
          <TabsTrigger value="production">Produção</TabsTrigger>
          <TabsTrigger value="billing">Faturamento</TabsTrigger>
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
                    pending={statusMutation.isPending}
                    onStatus={(status) =>
                      statusMutation.mutate({ item, status })
                    }
                    onBill={() => {
                      setBilling(item);
                      setQuantity(
                        String(
                          Math.max(0, item.quantity - item.billedQuantity),
                        ),
                      );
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
                    {formatNumber(item.quantity, 1)} ×{" "}
                    {formatCurrency(item.unitValue)}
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
                onBill={() => setBilling(item)}
              />
            ))}
          </div>
        </TabsContent>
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
                      {formatNumber(item.billedQuantity, 1)} de{" "}
                      {formatNumber(item.quantity, 1)} faturados
                    </p>
                  </div>
                  <StatusBadge status={item.billingStatus} />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setBilling(item);
                      setQuantity(
                        String(
                          Math.max(0, item.quantity - item.billedQuantity),
                        ),
                      );
                    }}
                    disabled={item.billingStatus === "BILLED"}
                  >
                    <Banknote className="size-4" />
                    Registrar
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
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
        open={!!billing}
        onOpenChange={(open) => !open && setBilling(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar faturamento parcial</DialogTitle>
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
              disabled={billMutation.isPending || !quantity}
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
  pending,
  onStatus,
  onBill,
}: {
  item: OrderItem;
  pending: boolean;
  onStatus: (status: string) => void;
  onBill: () => void;
}) {
  const action =
    item.status === "RELEASED"
      ? { label: "Iniciar produção", status: "IN_PRODUCTION", icon: Play }
      : item.status === "IN_PRODUCTION" || item.status === "OUTSOURCED"
        ? {
            label: "Concluir produção",
            status: "COMPLETED",
            icon: CheckCircle2,
          }
        : null;
  return (
    <div className="rounded-lg border p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{item.product.description}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {formatNumber(item.quantity, 1)} itens · prazo{" "}
            {formatDate(item.dueDate)}
          </p>
        </div>
        <StatusBadge status={item.deadlineStatus} />
        <StatusBadge status={item.status} />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {action && (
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
        {item.status === "RELEASED" && !item.outsourced && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onStatus("OUTSOURCED")}
            disabled={pending}
          >
            <Truck className="size-4" />
            Terceirizar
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
