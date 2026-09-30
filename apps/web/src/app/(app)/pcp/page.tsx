"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { addDays, format, isSameDay, startOfWeek } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  CalendarDays,
  ChevronRight,
  Columns3,
  List,
  Loader2,
  Search,
  Workflow,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { api, formatCurrency, formatDate, formatNumber } from "@/lib/api";
import type { ListResult, Order } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import { DataState, LoadingState } from "@/components/data-state";
import { StatusBadge } from "@/components/status-badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
const lanes = [
  ["WAITING", "Aguardando"],
  ["RELEASED", "Liberado"],
  ["IN_PRODUCTION", "Em produção"],
  ["OUTSOURCED", "Terceirizado"],
  ["COMPLETED", "Concluído"],
] as const;
export default function PcpPage() {
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["pcp", search],
    queryFn: () =>
      api<ListResult<Order>>(
        `/orders?pageSize=100&search=${encodeURIComponent(search)}`,
      ),
  });
  return (
    <>
      <PageHeader
        title="PCP"
        description="Priorize a operação em lista, Kanban ou calendário sem perder rastreabilidade."
        icon={Workflow}
      />
      <div className="relative mb-4 max-w-sm">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar OS, cliente ou produto…"
          className="pl-9"
        />
      </div>
      {query.isLoading ? (
        <LoadingState />
      ) : query.isError ? (
        <DataState
          type="error"
          action={{ label: "Tentar novamente", onClick: () => query.refetch() }}
        />
      ) : (
        <Tabs defaultValue="list">
          <TabsList className="mb-4">
            <TabsTrigger value="list">
              <List />
              Lista
            </TabsTrigger>
            <TabsTrigger value="kanban">
              <Columns3 />
              Kanban
            </TabsTrigger>
            <TabsTrigger value="calendar">
              <CalendarDays />
              Calendário
            </TabsTrigger>
          </TabsList>
          <TabsContent value="list">
            <PcpList orders={query.data?.items ?? []} />
          </TabsContent>
          <TabsContent value="kanban">
            <Kanban orders={query.data?.items ?? []} />
          </TabsContent>
          <TabsContent value="calendar">
            <CalendarView orders={query.data?.items ?? []} />
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}
function PcpList({ orders }: { orders: Order[] }) {
  if (!orders.length) return <DataState type="empty" />;
  return (
    <Card className="overflow-hidden">
      <div className="divide-y">
        {orders.flatMap((order) =>
          order.items.map((item) => (
            <Link
              href={`/pedidos/${order.id}`}
              key={item.id}
              className="grid gap-2 p-3 hover:bg-muted/60 sm:grid-cols-[90px_1fr_150px_90px_120px_22px] sm:items-center"
            >
              <span className="font-mono text-xs font-bold text-primary">
                #{order.number}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold">
                  {order.customer.name}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {item.product.description}
                </p>
              </div>
              <StatusBadge status={item.status} />
              <span className="text-right text-xs tabular">
                {formatNumber(item.quantity, 1)}
              </span>
              <div className="text-right">
                <p className="text-xs tabular">{formatDate(item.dueDate)}</p>
                <StatusBadge status={item.deadlineStatus} />
              </div>
              <ChevronRight className="size-4 text-muted-foreground" />
            </Link>
          )),
        )}
      </div>
    </Card>
  );
}
function Kanban({ orders }: { orders: Order[] }) {
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ itemId, status }: { itemId: string; status: string }) =>
      api(`/orders/items/${itemId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, note: "Movimentação pelo Kanban" }),
      }),
    onSuccess: () => {
      toast.success("Etapa atualizada.");
      qc.invalidateQueries({ queryKey: ["pcp"] });
    },
    onError: (error) => toast.error(error.message),
  });
  const items = orders.flatMap((order) =>
    order.items.map((item) => ({ order, item })),
  );
  return (
    <div className="grid min-w-max grid-cols-5 gap-3 overflow-x-auto pb-4">
      {lanes.map(([status, label]) => (
        <section key={status} className="w-[280px] rounded-lg bg-muted/70 p-2">
          <header className="mb-2 flex items-center justify-between px-1 py-2">
            <span className="text-xs font-semibold uppercase tracking-wider">
              {label}
            </span>
            <span className="rounded bg-card px-2 py-0.5 text-[11px] tabular">
              {items.filter((row) => row.item.status === status).length}
            </span>
          </header>
          <div className="space-y-2">
            {items
              .filter((row) => row.item.status === status)
              .map(({ order, item }) => (
                <div
                  key={item.id}
                  className="rounded-lg border bg-card p-3 shadow-card"
                >
                  <div className="flex items-center justify-between">
                    <Link
                      href={`/pedidos/${order.id}`}
                      className="font-mono text-xs font-bold text-primary"
                    >
                      OS #{order.number}
                    </Link>
                    {mutation.isPending && (
                      <Loader2 className="size-3 animate-spin" />
                    )}
                  </div>
                  <p className="mt-2 truncate text-xs font-semibold">
                    {order.customer.name}
                  </p>
                  <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">
                    {item.product.description}
                  </p>
                  <div className="mt-3 flex items-center justify-between">
                    <StatusBadge status={item.deadlineStatus} />
                    <span className="text-[11px] tabular">
                      {formatDate(item.dueDate)}
                    </span>
                  </div>
                  {status !== "COMPLETED" && (
                    <select
                      aria-label="Mover etapa"
                      className="mt-3 h-8 w-full rounded border bg-background px-2 text-xs"
                      value=""
                      onChange={(e) =>
                        e.target.value &&
                        confirm("Mover este item e registrar no histórico?") &&
                        mutation.mutate({
                          itemId: item.id,
                          status: e.target.value,
                        })
                      }
                    >
                      <option value="">Mover para…</option>
                      {allowed(status).map((next) => (
                        <option key={next} value={next}>
                          {lanes.find((l) => l[0] === next)?.[1]}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}
function allowed(status: string) {
  return status === "WAITING"
    ? ["RELEASED"]
    : status === "RELEASED"
      ? ["IN_PRODUCTION", "OUTSOURCED"]
      : status === "IN_PRODUCTION" || status === "OUTSOURCED"
        ? ["COMPLETED"]
        : [];
}
function CalendarView({ orders }: { orders: Order[] }) {
  const start = startOfWeek(new Date(), { weekStartsOn: 1 });
  const days = useMemo(
    () => Array.from({ length: 14 }, (_, i) => addDays(start, i)),
    [start],
  );
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-7">
      {days.map((day) => {
        const due = orders.filter((order) =>
          isSameDay(new Date(order.dueDate), day),
        );
        return (
          <div key={day.toISOString()} className="min-h-40 bg-card p-2">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase text-muted-foreground">
                {format(day, "EEE", { locale: ptBR })}
              </span>
              <span
                className={`grid size-7 place-items-center rounded-full text-xs font-semibold ${isSameDay(day, new Date()) ? "bg-primary text-primary-foreground" : ""}`}
              >
                {format(day, "d")}
              </span>
            </div>
            <div className="space-y-1">
              {due.map((order) => (
                <Link
                  key={order.id}
                  href={`/pedidos/${order.id}`}
                  className="block rounded border-l-2 border-primary bg-secondary/60 p-2"
                >
                  <p className="font-mono text-[10px] font-bold">
                    #{order.number}
                  </p>
                  <p className="truncate text-[10px]">{order.customer.name}</p>
                  <p className="mt-1 text-[10px] font-semibold">
                    {formatCurrency(order.totalValue)}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
