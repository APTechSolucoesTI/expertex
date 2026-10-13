"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertTriangle,
  Ban,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Columns3,
  FilterX,
  GripVertical,
  List,
  Loader2,
  Search,
  WalletCards,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { DataState, LoadingState } from "@/components/data-state";
import {
  MultiCombobox,
  type ComboboxOption,
} from "@/components/multi-combobox";
import { PageHeader } from "@/components/page-header";
import {
  ItemStatusSummary,
  OrderStatusSummary,
} from "@/components/order-status";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, formatCurrency, formatDate, formatNumber } from "@/lib/api";
import type { ListResult, Order, OrderItem, User } from "@/lib/types";
import { cn } from "@/lib/utils";

import { productionLanes } from "@expertex/shared";
import { OutsourcingBoard } from "@/components/outsourcing-board";
import { OrderViewPagination } from "@/components/order-view-pagination";
import { fetchCalendarOrders, invalidateOrderViews } from "@/lib/order-views";

const lanes = productionLanes;
const statusOptions: ComboboxOption[] = lanes.map(([value, label]) => ({
  value,
  label,
}));

export default function PcpPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState("kanban");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [statuses, setStatuses] = useState<string[]>([]);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [calendarMonth, setCalendarMonth] = useState(() =>
    startOfMonth(new Date()),
  );
  const commonParams = useMemo(() => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
      view:
        tab === "third-parties"
          ? "third-parties"
          : tab === "canceled"
            ? "canceled"
            : "production",
      search,
      sortDirection: "desc",
    });
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (statuses.length) params.set("status", statuses.join(","));
    return params;
  }, [from, search, statuses, to, tab, page, pageSize]);
  const query = useQuery({
    queryKey: ["pcp", commonParams.toString()],
    queryFn: () => api<ListResult<Order>>(`/orders?${commonParams}`),
  });
  const userQuery = useQuery({
    queryKey: ["me"],
    queryFn: () => api<User>("/auth/me"),
  });
  const calendarStart = startOfWeek(startOfMonth(calendarMonth), {
    weekStartsOn: 1,
  });
  const calendarEnd = endOfWeek(endOfMonth(calendarMonth), { weekStartsOn: 1 });
  const calendarParams = useMemo(() => {
    const params = new URLSearchParams({
      pageSize: "100",
      search,
      from: format(calendarStart, "yyyy-MM-dd"),
      to: format(calendarEnd, "yyyy-MM-dd"),
    });
    if (statuses.length) params.set("status", statuses.join(","));
    return params;
  }, [calendarEnd, calendarStart, search, statuses]);
  const calendarQuery = useQuery({
    queryKey: ["pcp-calendar", calendarParams.toString()],
    queryFn: () => fetchCalendarOrders(calendarParams),
    enabled: tab === "calendar",
  });
  const statusMutation = useMutation({
    mutationFn: ({ itemId, status }: { itemId: string; status: string }) =>
      api(`/orders/items/${itemId}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          note: "Movimentação pelo Kanban",
        }),
      }),
    onSuccess: () => {
      toast.success("Etapa atualizada.");
      qc.invalidateQueries({ queryKey: ["pcp"] });
      qc.invalidateQueries({ queryKey: ["pcp-calendar"] });
      qc.invalidateQueries({ queryKey: ["orders"] });
      void invalidateOrderViews(qc);
    },
    onError: (error) => toast.error(error.message),
  });
  const cancelMutation = useMutation({
    mutationFn: (orderId: string) =>
      api(`/orders/${orderId}/cancel`, { method: "POST" }),
    onSuccess: () => {
      toast.success("Ordem cancelada.");
      setCancelTarget(null);
      qc.invalidateQueries({ queryKey: ["pcp"] });
      qc.invalidateQueries({ queryKey: ["pcp-calendar"] });
      qc.invalidateQueries({ queryKey: ["orders"] });
    },
    onError: (error) => toast.error(error.message),
  });
  useEffect(() => {
    if (
      query.data &&
      page > Math.max(1, Math.ceil(query.data.total / pageSize))
    )
      setPage(Math.max(1, Math.ceil(query.data.total / pageSize)));
  }, [query.data, page, pageSize]);
  const orders = useMemo(() => query.data?.items ?? [], [query.data?.items]);
  const canViewFinancial =
    userQuery.data?.permissions.includes("orders:bill") ?? false;
  const hasPcpAccess =
    userQuery.data?.permissions.includes("pcp:view") ?? false;
  const canMove =
    userQuery.data?.permissions.includes("orders:change_production") ?? false;
  const canCancel =
    userQuery.data?.permissions.includes("orders:edit") ?? false;
  const metrics = useMemo(
    () => ({
      overdue: orders.filter((order) =>
        order.items.some((item) => item.deadlineStatus === "OVERDUE"),
      ).length,
      value: orders.reduce((sum, order) => sum + (order.totalValue ?? 0), 0),
    }),
    [orders],
  );
  const cancelOrder = (order: Order) => setCancelTarget(order);

  if (userQuery.isLoading) return <LoadingState />;
  if (!hasPcpAccess) return <DataState type="forbidden" />;

  return (
    <>
      <PageHeader
        title="PCP administrativo"
        description="Planejamento, prioridades, prazos e visão financeira da carteira de produção."
        icon={Workflow}
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Metric
          label="Ordens na visão"
          value={formatNumber(query.data?.total ?? 0)}
          icon={Workflow}
        />
        <Metric
          label="Ordens com atraso nesta página"
          value={formatNumber(metrics.overdue)}
          icon={AlertTriangle}
          danger
        />
        {canViewFinancial && (
          <Metric
            label="Valor nesta página"
            value={formatCurrency(metrics.value)}
            icon={WalletCards}
          />
        )}
      </div>
      <section className="mb-5 rounded-lg border bg-card p-3 shadow-card">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-56 flex-1 sm:max-w-80">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              aria-label="Buscar OS, cliente ou produto"
              placeholder="Buscar OS, cliente ou produto…"
              className="h-9 pl-9"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            Prazo ≥
            <Input
              aria-label="Prazo maior ou igual a"
              type="date"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                setPage(1);
              }}
              className="h-9 w-36 text-foreground"
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            Prazo ≤
            <Input
              aria-label="Prazo menor ou igual a"
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => {
                setTo(event.target.value);
                setPage(1);
              }}
              className="h-9 w-36 text-foreground"
            />
          </label>
          {tab !== "third-parties" && tab !== "canceled" && (
            <MultiCombobox
              label="Status"
              options={statusOptions}
              value={statuses}
              onChange={(next) => {
                setStatuses(next);
                setPage(1);
              }}
              className="w-44"
            />
          )}
          {(from || to || statuses.length > 0) && (
            <Button
              variant="ghost"
              size="sm"
              className="h-9"
              onClick={() => {
                setFrom("");
                setTo("");
                setStatuses([]);
                setPage(1);
              }}
            >
              <FilterX className="size-4" /> Limpar filtros
            </Button>
          )}
        </div>
      </section>
      {query.isLoading ? (
        <LoadingState />
      ) : query.isError ? (
        <DataState
          type="error"
          action={{ label: "Tentar novamente", onClick: () => query.refetch() }}
        />
      ) : (
        <Tabs
          value={tab}
          onValueChange={(next) => {
            setTab(next);
            setStatuses([]);
            setPage(1);
          }}
        >
          <TabsList className="mb-4 h-auto max-w-full flex-wrap justify-start gap-1">
            <TabsTrigger value="kanban">
              <Columns3 /> Kanban
            </TabsTrigger>
            <TabsTrigger value="list">
              <List /> Lista administrativa
            </TabsTrigger>
            <TabsTrigger value="third-parties">Terceiros</TabsTrigger>
            <TabsTrigger value="canceled">Cancelados</TabsTrigger>
            <TabsTrigger value="calendar">
              <CalendarDays /> Agenda
            </TabsTrigger>
          </TabsList>
          {tab !== "calendar" && (
            <OrderViewPagination
              page={page}
              pageSize={pageSize}
              total={query.data?.total ?? 0}
              pending={query.isFetching}
              onPage={setPage}
              onPageSize={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          )}
          <TabsContent value="kanban">
            <Kanban
              orders={orders.map((order) => ({
                ...order,
                items: order.items.filter(
                  (item) =>
                    !statuses.length || statuses.includes(item.boardStage),
                ),
              }))}
              pending={statusMutation.isPending || cancelMutation.isPending}
              canMove={canMove}
              canCancel={canCancel}
              onMove={(itemId, status) =>
                statusMutation.mutate({ itemId, status })
              }
              onCancel={cancelOrder}
            />
          </TabsContent>
          <TabsContent value="list">
            <PcpList
              orders={orders}
              onCancel={cancelOrder}
              canceling={cancelMutation.isPending}
              canCancel={canCancel}
            />
          </TabsContent>
          <TabsContent value="third-parties">
            <OutsourcingBoard
              orders={orders}
              administrative
              canReceive={canMove}
              pending={cancelMutation.isPending}
              onCancel={canCancel ? cancelOrder : undefined}
            />
          </TabsContent>
          <TabsContent value="canceled">
            <PcpList
              orders={orders}
              onCancel={cancelOrder}
              canceling={cancelMutation.isPending}
              canCancel={canCancel}
            />
          </TabsContent>
          <TabsContent value="calendar">
            <CalendarView
              month={calendarMonth}
              onMonthChange={setCalendarMonth}
              orders={calendarQuery.data?.items ?? []}
              loading={calendarQuery.isLoading}
              error={calendarQuery.isError}
              onRetry={() => calendarQuery.refetch()}
            />
          </TabsContent>
          {tab !== "calendar" && (
            <OrderViewPagination
              page={page}
              pageSize={pageSize}
              total={query.data?.total ?? 0}
              pending={query.isFetching}
              onPage={setPage}
              onPageSize={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          )}
        </Tabs>
      )}
      <Dialog
        open={!!cancelTarget}
        onOpenChange={(open) => !open && setCancelTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancelar a OS #{cancelTarget?.number}?</DialogTitle>
            <DialogDescription>
              Todos os itens ativos serão cancelados. A ordem será preservada e
              a ação ficará registrada no histórico.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCancelTarget(null)}
              disabled={cancelMutation.isPending}
            >
              Voltar
            </Button>
            <Button
              variant="destructive"
              disabled={cancelMutation.isPending || !cancelTarget}
              onClick={() =>
                cancelTarget && cancelMutation.mutate(cancelTarget.id)
              }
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

function Metric({
  label,
  value,
  icon: Icon,
  danger = false,
}: {
  label: string;
  value: string;
  icon: typeof Workflow;
  danger?: boolean;
}) {
  return (
    <Card className="gap-0 py-0 shadow-card">
      <CardContent className="flex items-center gap-3 p-4">
        <span
          className={cn(
            "grid size-9 place-items-center rounded-md bg-secondary text-secondary-foreground",
            danger &&
              "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300",
          )}
        >
          <Icon className="size-4" />
        </span>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {label}
          </p>
          <p className="mt-0.5 text-lg font-bold tabular">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function PcpList({
  orders,
  onCancel,
  canceling,
  canCancel,
}: {
  orders: Order[];
  onCancel: (order: Order) => void;
  canceling: boolean;
  canCancel: boolean;
}) {
  if (!orders.length)
    return (
      <DataState
        type="empty"
        title="Nenhuma ordem nesta visão"
        description="Ajuste o período ou os demais filtros."
      />
    );
  return (
    <Card className="gap-0 overflow-hidden py-0 shadow-card">
      <div className="divide-y">
        {orders.map((order) => (
          <div
            key={order.id}
            className="grid gap-3 p-3 hover:bg-muted/50 lg:grid-cols-[88px_minmax(170px,1fr)_minmax(230px,1.5fr)_92px_110px_80px] lg:items-center"
          >
            <Link
              href={`/pedidos/${order.id}?origem=pcp`}
              className="font-mono text-xs font-bold text-primary"
            >
              #{order.number}
            </Link>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold">
                {order.customer.name}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {order.items.map((item) => item.product.description).join(", ")}
              </p>
            </div>
            <OrderStatusSummary order={order} />
            <span className="text-xs tabular">{formatDate(order.dueDate)}</span>
            <span className="text-right text-xs font-semibold tabular">
              {order.financialAccess
                ? formatCurrency(order.totalValue ?? 0)
                : "Restrito"}
            </span>
            <div className="flex justify-end gap-1">
              {order.operationalStatus !== "CANCELED" && canCancel && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 text-destructive"
                  aria-label={`Cancelar OS ${order.number}`}
                  disabled={canceling}
                  onClick={() => onCancel(order)}
                >
                  <Ban className="size-4" />
                </Button>
              )}
              <Button asChild variant="ghost" size="icon" className="size-8">
                <Link
                  href={`/pedidos/${order.id}?origem=pcp`}
                  aria-label={`Abrir OS ${order.number}`}
                >
                  <ChevronRight className="size-4" />
                </Link>
              </Button>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function Kanban({
  orders,
  pending,
  canMove,
  canCancel,
  onMove,
  onCancel,
}: {
  orders: Order[];
  pending: boolean;
  canMove: boolean;
  canCancel: boolean;
  onMove: (itemId: string, status: string) => void;
  onCancel: (order: Order) => void;
}) {
  const [dragging, setDragging] = useState<{
    itemId: string;
    status: string;
  } | null>(null);
  const [overLane, setOverLane] = useState<string | null>(null);
  const items = orders.flatMap((order) =>
    order.items
      .filter((item) => item.status !== "CANCELED")
      .map((item) => ({ order, item })),
  );
  const drop = (status: string) => {
    if (!dragging) return;
    if (!allowed(dragging.status).includes(status))
      toast.error("Essa mudança de etapa não é permitida.");
    else onMove(dragging.itemId, status);
    setDragging(null);
    setOverLane(null);
  };
  return (
    <div className="overflow-x-auto pb-4">
      <div className="grid min-w-[1100px] grid-cols-5 gap-3">
        {lanes.map(([status, label]) => {
          const laneItems = items.filter(
            (row) => row.item.boardStage === status,
          );
          const accepts = dragging
            ? allowed(dragging.status).includes(status)
            : false;
          return (
            <section
              key={status}
              aria-label={label}
              onDragOver={(event) => {
                if (accepts) event.preventDefault();
                setOverLane(status);
              }}
              onDragLeave={() => setOverLane(null)}
              onDrop={(event) => {
                event.preventDefault();
                drop(status);
              }}
              className={cn(
                "min-w-0 rounded-lg border border-transparent bg-muted/60 p-2 transition",
                overLane === status &&
                  accepts &&
                  "border-primary bg-primary/5 ring-2 ring-primary/20",
              )}
            >
              <header className="mb-2 flex items-center justify-between px-1 py-2">
                <span className="text-xs font-semibold uppercase tracking-wider">
                  {label}
                </span>
                <span className="rounded bg-card px-2 py-0.5 text-xs tabular">
                  {laneItems.length}
                </span>
              </header>
              <div className="min-h-28 space-y-2">
                {laneItems.map(({ order, item }) => (
                  <article
                    key={item.id}
                    draggable={
                      canMove && !pending && allowed(item.boardStage).length > 0
                    }
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", item.id);
                      setDragging({ itemId: item.id, status: item.boardStage });
                    }}
                    onDragEnd={() => {
                      setDragging(null);
                      setOverLane(null);
                    }}
                    className={cn(
                      "rounded-lg border bg-card p-3 shadow-card transition",
                      dragging?.itemId === item.id && "opacity-45",
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <GripVertical
                        className={cn(
                          "size-4 text-muted-foreground",
                          canMove ? "cursor-grab" : "opacity-40",
                        )}
                      />
                      <Link
                        href={`/pedidos/${order.id}?origem=pcp`}
                        className="font-mono text-xs font-bold text-primary"
                      >
                        OS #{order.number}
                      </Link>
                      {pending && dragging?.itemId === item.id && (
                        <Loader2 className="ml-auto size-3 animate-spin" />
                      )}
                    </div>
                    <p className="mt-2 truncate text-xs font-semibold">
                      {order.customer.name}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                      {item.product.description}
                    </p>
                    <div className="mt-3">
                      <ItemStatusSummary item={item} compact />
                      <p className="mt-2 text-xs tabular-nums text-muted-foreground">
                        Prazo: {formatDate(item.dueDate)}
                      </p>
                    </div>
                    {order.financialAccess && (
                      <div className="mt-3 flex items-center justify-between border-t pt-2">
                        <span className="text-[10px] text-muted-foreground">
                          Valor do item
                        </span>
                        <span className="text-xs font-semibold tabular">
                          {formatCurrency(
                            item.quantity * (item.unitValue ?? 0),
                          )}
                        </span>
                      </div>
                    )}
                    <div className="mt-3 flex items-center gap-2">
                      {order.financialAccess &&
                        item.boardStage === "COMPLETED" && (
                          <Button asChild size="sm" variant="outline">
                            <Link href={`/pedidos/${order.id}?origem=pcp`}>
                              Faturar
                            </Link>
                          </Button>
                        )}
                      {canMove && allowed(status).length > 0 && (
                        <select
                          aria-label={`Mover etapa da OS ${order.number}`}
                          disabled={pending}
                          className="h-11 sm:h-8 min-w-0 flex-1 rounded border bg-background px-2 text-xs"
                          value=""
                          onChange={(event) =>
                            event.target.value &&
                            onMove(item.id, event.target.value)
                          }
                        >
                          <option value="">Mover para…</option>
                          {allowed(status).map((next) => (
                            <option key={next} value={next}>
                              {lanes.find(([stage]) => stage === next)?.[1]}
                            </option>
                          ))}
                        </select>
                      )}
                      {canCancel && order.operationalStatus !== "CANCELED" && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 text-destructive"
                          aria-label={`Cancelar OS ${order.number}`}
                          disabled={pending}
                          onClick={() => onCancel(order)}
                        >
                          <Ban className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  </article>
                ))}
                {!laneItems.length && (
                  <div
                    className={cn(
                      "grid min-h-24 place-items-center rounded-md border border-dashed text-xs text-muted-foreground",
                      accepts && "border-primary/50 text-primary",
                    )}
                  >
                    <span>{accepts ? "Solte o item aqui" : "Nenhum item"}</span>
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function allowed(status: string): string[] {
  return status === "WAITING"
    ? ["RELEASED"]
    : status === "RELEASED"
      ? ["IN_PRODUCTION"]
      : status === "IN_PRODUCTION"
        ? ["COMPLETED"]
        : [];
}

function CalendarView({
  month,
  onMonthChange,
  orders,
  loading,
  error,
  onRetry,
}: {
  month: Date;
  onMonthChange: (month: Date) => void;
  orders: Order[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}) {
  const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
  const end = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
  const days = useMemo(
    () =>
      Array.from(
        {
          length:
            Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1,
        },
        (_, index) => addDays(start, index),
      ),
    [end, start],
  );
  const entries = orders.flatMap((order) =>
    order.items
      .filter((item) => item.status !== "CANCELED")
      .map((item) => ({ order, item })),
  );
  return (
    <Card className="gap-0 overflow-hidden py-0 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <div>
          <h2 className="text-base font-semibold capitalize">
            {format(month, "MMMM 'de' yyyy", { locale: ptBR })}
          </h2>
          <p className="text-xs text-muted-foreground">
            Prazos por item de produção
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            aria-label="Mês anterior"
            onClick={() => onMonthChange(subMonths(month, 1))}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-8"
            onClick={() => onMonthChange(startOfMonth(new Date()))}
          >
            Hoje
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            aria-label="Próximo mês"
            onClick={() => onMonthChange(addMonths(month, 1))}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>
      {loading ? (
        <LoadingState rows={6} />
      ) : error ? (
        <DataState
          type="error"
          action={{ label: "Tentar novamente", onClick: onRetry }}
        />
      ) : (
        <div className="overflow-x-auto">
          <div className="min-w-[980px]">
            <div className="grid grid-cols-7 border-b bg-muted/50">
              {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map(
                (label) => (
                  <div
                    key={label}
                    className="px-3 py-2 text-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    {label}
                  </div>
                ),
              )}
            </div>
            <div className="grid grid-cols-7 gap-px bg-border">
              {days.map((day) => {
                const dayKey = format(day, "yyyy-MM-dd");
                const due = entries.filter(
                  ({ item }) => item.dueDate.slice(0, 10) === dayKey,
                );
                return (
                  <div
                    key={day.toISOString()}
                    className={cn(
                      "min-h-36 bg-card p-2",
                      !isSameMonth(day, month) &&
                        "bg-muted/35 text-muted-foreground",
                    )}
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span
                        className={cn(
                          "grid size-7 place-items-center rounded-full text-xs font-semibold",
                          isSameDay(day, new Date()) &&
                            "bg-primary text-primary-foreground",
                        )}
                      >
                        {format(day, "d")}
                      </span>
                      {due.length > 0 && (
                        <span className="text-[10px] text-muted-foreground">
                          {due.length} {due.length === 1 ? "item" : "itens"}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {due.slice(0, 3).map(({ order, item }) => (
                        <CalendarEntry
                          key={item.id}
                          order={order}
                          item={item}
                        />
                      ))}
                      {due.length > 3 && (
                        <p className="px-1 text-[10px] font-medium text-primary">
                          + {due.length - 3} itens no dia
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

function CalendarEntry({ order, item }: { order: Order; item: OrderItem }) {
  const border =
    item.deadlineStatus === "OVERDUE"
      ? "border-l-red-500"
      : item.deadlineStatus === "DUE_SOON"
        ? "border-l-amber-500"
        : "border-l-primary";
  return (
    <Link
      href={`/pedidos/${order.id}?origem=pcp`}
      className={cn(
        "block rounded-md border border-l-[3px] bg-background p-2 transition hover:bg-secondary/70",
        border,
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="font-mono text-[10px] font-bold text-primary">
          #{order.number}
        </span>
      </div>
      <div className="mt-1.5">
        <ItemStatusSummary item={item} compact />
      </div>
      <p className="mt-1 truncate text-[10px] font-medium">
        {order.customer.name}
      </p>
      <p className="truncate text-[10px] text-muted-foreground">
        {item.product.description}
      </p>
      {order.financialAccess && (
        <p className="mt-1 text-right text-[10px] font-semibold tabular">
          {formatCurrency(item.quantity * (item.unitValue ?? 0))}
        </p>
      )}
    </Link>
  );
}
