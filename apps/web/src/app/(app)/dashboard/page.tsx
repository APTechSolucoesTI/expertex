"use client";
import { useQuery } from "@tanstack/react-query";
import { format, startOfMonth, subDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  Boxes,
  CalendarClock,
  ChartNoAxesCombined,
  CircleDollarSign,
  Clock3,
  Factory,
  Layers3,
  PackageCheck,
  SlidersHorizontal,
  Truck,
} from "lucide-react";
import { api, formatCurrency, formatNumber } from "@/lib/api";
import type { DashboardData, Order } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { DataState, LoadingState } from "@/components/data-state";
import { StatusBadge } from "@/components/status-badge";

const statusLabel: Record<string, string> = {
  WAITING: "Aguardando",
  RELEASED: "Liberado",
  IN_PRODUCTION: "Em produção",
  OUTSOURCED: "Terceirizado",
  COMPLETED: "Concluído",
  CANCELED: "Cancelado",
};
const categoryLabel: Record<string, string> = {
  CURTAIN: "Cortinas",
  BLIND: "Persianas",
  HARDWARE: "Ferragens",
};
const colors = [
  "#1686a7",
  "#0d2b5e",
  "#00a7b5",
  "#eab308",
  "#667085",
  "#e7000b",
];
export default function DashboardPage() {
  const [period, setPeriod] = useState("30");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [outsourced, setOutsourced] = useState("all");
  const [drill, setDrill] = useState<string | null>(null);
  const to = new Date();
  const from =
    period === "month" ? startOfMonth(to) : subDays(to, Number(period));
  const params = new URLSearchParams({
    from: format(from, "yyyy-MM-dd"),
    to: format(to, "yyyy-MM-dd"),
  });
  if (category !== "all") params.set("category", category);
  if (status !== "all") params.set("status", status);
  if (outsourced !== "all") params.set("outsourced", outsourced);
  const query = useQuery({
    queryKey: ["dashboard", params.toString()],
    queryFn: () => api<DashboardData>(`/dashboard/overview?${params}`),
  });
  const drillQuery = useQuery({
    queryKey: ["dashboard-drill", drill, params.toString()],
    queryFn: () =>
      api<{ items: Order[]; total: number }>(
        `/dashboard/drilldown?metric=${drill}&${params}`,
      ),
    enabled: !!drill,
  });
  return (
    <>
      <PageHeader
        title="Visão geral da produção"
        description={`Indicadores consolidados até ${format(to, "dd 'de' MMMM", { locale: ptBR })}. Clique em uma métrica para abrir os pedidos relacionados.`}
        icon={ChartNoAxesCombined}
      />
      <div className="mb-5 flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3 shadow-card">
        <div className="mr-1 flex items-center gap-2 text-xs font-semibold text-muted-foreground">
          <SlidersHorizontal className="size-4" />
          Filtros
        </div>
        <Select value={period} onValueChange={setPeriod}>
          <SelectTrigger className="h-9 w-[150px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">Últimos 7 dias</SelectItem>
            <SelectItem value="30">Últimos 30 dias</SelectItem>
            <SelectItem value="90">Últimos 90 dias</SelectItem>
            <SelectItem value="month">Este mês</SelectItem>
            <SelectItem value="365">Este ano</SelectItem>
          </SelectContent>
        </Select>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="h-9 w-[150px]">
            <SelectValue placeholder="Categoria" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas categorias</SelectItem>
            <SelectItem value="CURTAIN">Cortinas</SelectItem>
            <SelectItem value="BLIND">Persianas</SelectItem>
            <SelectItem value="HARDWARE">Ferragens</SelectItem>
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-9 w-[160px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os status</SelectItem>
            <SelectItem value="RELEASED">Liberado</SelectItem>
            <SelectItem value="IN_PRODUCTION">Em produção</SelectItem>
            <SelectItem value="OUTSOURCED">Terceirizado</SelectItem>
            <SelectItem value="COMPLETED">Concluído</SelectItem>
          </SelectContent>
        </Select>
        <Select value={outsourced} onValueChange={setOutsourced}>
          <SelectTrigger className="h-9 w-[150px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Própria e terceira</SelectItem>
            <SelectItem value="false">Produção própria</SelectItem>
            <SelectItem value="true">Terceirizada</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {query.isLoading ? (
        <LoadingState rows={10} />
      ) : query.isError ? (
        <DataState
          type="error"
          action={{ label: "Tentar novamente", onClick: () => query.refetch() }}
        />
      ) : (
        query.data && <DashboardContent data={query.data} onDrill={setDrill} />
      )}
      <Sheet open={!!drill} onOpenChange={(open) => !open && setDrill(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>Pedidos relacionados</SheetTitle>
            <SheetDescription>
              Registros que compõem o indicador selecionado.
            </SheetDescription>
          </SheetHeader>
          <div className="mt-6 space-y-2">
            {drillQuery.isLoading ? (
              <LoadingState />
            ) : drillQuery.data?.items.length ? (
              drillQuery.data.items.map((order) => (
                <a
                  href={`/pedidos/${order.id}`}
                  key={order.id}
                  className="flex items-center gap-3 rounded-lg border p-3 hover:bg-muted"
                >
                  <div className="grid size-10 place-items-center rounded bg-secondary font-mono text-xs font-bold text-secondary-foreground">
                    {order.number}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {order.customer.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatNumber(order.totalQuantity, 1)} itens ·{" "}
                      {formatCurrency(order.totalValue)}
                    </p>
                  </div>
                  <StatusBadge status={order.operationalStatus} />
                  <ArrowUpRight className="size-4 text-muted-foreground" />
                </a>
              ))
            ) : (
              <DataState type="empty" />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
function DashboardContent({
  data,
  onDrill,
}: {
  data: DashboardData;
  onDrill: (metric: string) => void;
}) {
  const cards = [
    {
      label: "Ordens no período",
      value: formatNumber(data.cards.orders),
      detail: `${formatNumber(data.cards.quantity, 1)} peças`,
      icon: Boxes,
      metric: "orders",
    },
    {
      label: "Em produção",
      value: formatCurrency(data.cards.productionValue),
      detail: `Ticket médio ${formatCurrency(data.cards.averageTicket)}`,
      icon: Factory,
      metric: "production",
    },
    {
      label: "Pedidos atrasados",
      value: formatNumber(data.cards.overdue),
      detail: `${data.cards.dueSoon} vencendo em breve`,
      icon: AlertTriangle,
      metric: "overdue",
      danger: data.cards.overdue > 0,
    },
    {
      label: "Faturado",
      value: formatCurrency(data.cards.billedValue),
      detail: `${formatCurrency(data.cards.pendingValue)} pendente`,
      icon: Banknote,
      metric: "billed",
    },
    {
      label: "Entregue no prazo",
      value: `${data.cards.onTimeRate.toFixed(1).replace(".", ",")}%`,
      detail: "das ordens concluídas",
      icon: PackageCheck,
      metric: "ontime",
    },
    {
      label: "Terceirizados",
      value: formatNumber(data.cards.outsourced),
      detail: "itens acompanhados",
      icon: Truck,
      metric: "outsourced",
    },
  ];
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-6">
        {cards.map((card) => (
          <button
            key={card.label}
            onClick={() => onDrill(card.metric)}
            className="group rounded-lg border bg-card p-4 text-left shadow-card transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
          >
            <div className="flex items-start justify-between">
              <span
                className={`grid size-8 place-items-center rounded-md ${card.danger ? "bg-[var(--danger-bg)] text-[var(--danger-text)]" : "bg-secondary text-secondary-foreground"}`}
              >
                <card.icon className="size-4" />
              </span>
              <ArrowUpRight className="size-3.5 text-muted-foreground opacity-0 transition group-hover:opacity-100" />
            </div>
            <p className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {card.label}
            </p>
            <p className="mt-1 text-xl font-bold tabular">{card.value}</p>
            <p className="mt-1 truncate text-[11px] text-muted-foreground">
              {card.detail}
            </p>
          </button>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.65fr_1fr]">
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="text-base">Ritmo de produção</CardTitle>
            <CardDescription>
              Produzido, faturado e pendente por mês
            </CardDescription>
          </CardHeader>
          <CardContent className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.productionByMonth}>
                <defs>
                  <linearGradient id="produced" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1686a7" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#1686a7" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="var(--border)"
                />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11 }}
                  tickFormatter={(value) =>
                    format(new Date(`${value}-02`), "MMM/yy", { locale: ptBR })
                  }
                />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    borderColor: "var(--border)",
                    background: "var(--popover)",
                    fontSize: 12,
                  }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                <Area
                  type="monotone"
                  dataKey="produced"
                  name="Produzido"
                  stroke="#1686a7"
                  fill="url(#produced)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="billed"
                  name="Faturado"
                  stroke="#0d2b5e"
                  fill="transparent"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="pending"
                  name="Pendente"
                  stroke="#eab308"
                  fill="transparent"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="text-base">Status da produção</CardTitle>
            <CardDescription>
              Distribuição da quantidade por etapa
            </CardDescription>
          </CardHeader>
          <CardContent className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.status.map((item) => ({
                    ...item,
                    label: statusLabel[item.name] ?? item.name,
                  }))}
                  dataKey="value"
                  nameKey="label"
                  innerRadius={66}
                  outerRadius={98}
                  paddingAngle={2}
                >
                  {data.status.map((_, index) => (
                    <Cell key={index} fill={colors[index % colors.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    borderColor: "var(--border)",
                    background: "var(--popover)",
                    fontSize: 12,
                  }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="shadow-card xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Produtos em destaque</CardTitle>
              <CardDescription>Top 10 por valor produzido</CardDescription>
            </div>
            <CircleDollarSign className="size-5 text-muted-foreground" />
          </CardHeader>
          <CardContent className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.topProducts}
                layout="vertical"
                margin={{ left: 10 }}
              >
                <CartesianGrid
                  horizontal={false}
                  strokeDasharray="3 3"
                  stroke="var(--border)"
                />
                <XAxis type="number" hide />
                <YAxis
                  dataKey="label"
                  type="category"
                  width={150}
                  tick={{ fontSize: 10 }}
                  tickFormatter={(v) =>
                    v.length > 24 ? `${v.slice(0, 24)}…` : v
                  }
                />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value))}
                  contentStyle={{
                    borderRadius: 8,
                    borderColor: "var(--border)",
                    background: "var(--popover)",
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey="value"
                  name="Valor"
                  fill="#1686a7"
                  radius={[0, 4, 4, 0]}
                  maxBarSize={18}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Layers3 className="size-4 text-primary" />
              Materiais mais utilizados
            </CardTitle>
            <CardDescription>Consumo acumulado no período</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1">
            {data.topMaterials.slice(0, 7).map((item, index) => (
              <div
                key={item.label}
                className="flex items-center gap-3 border-b py-2.5 last:border-0"
              >
                <span className="w-5 font-mono text-[11px] text-muted-foreground">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate text-xs font-semibold"
                    title={item.label}
                  >
                    {item.label}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {item.orders} pedidos
                  </p>
                </div>
                <span className="text-xs font-semibold tabular">
                  {formatNumber(item.quantity, 1)}
                </span>
              </div>
            ))}
            {!data.topMaterials.length && (
              <DataState
                type="empty"
                title="Sem consumo no período"
                description="Associe materiais aos itens para acompanhar o ranking."
              />
            )}
          </CardContent>
        </Card>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="text-base">Produção por categoria</CardTitle>
            <CardDescription>
              Cortinas, persianas e ferragens no mesmo PCP
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.category.map((item) => ({
                  ...item,
                  label: categoryLabel[item.name] ?? item.name,
                }))}
              >
                <CartesianGrid
                  vertical={false}
                  strokeDasharray="3 3"
                  stroke="var(--border)"
                />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    borderColor: "var(--border)",
                    background: "var(--popover)",
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey="value"
                  name="Quantidade"
                  fill="#1a6b8a"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={52}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarClock className="size-4 text-primary" />
              Capacidade de produção
            </CardTitle>
            <CardDescription>
              Ocupação aparece quando a capacidade diária estiver configurada
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.capacities.length ? (
              <div className="space-y-3">
                {data.capacities.slice(0, 6).map((item) => (
                  <div
                    key={`${item.category}-${item.date}`}
                    className="flex items-center justify-between rounded-md bg-muted px-3 py-2 text-xs"
                  >
                    <span>{categoryLabel[item.category]}</span>
                    <span className="font-semibold tabular">
                      {formatNumber(item.capacity, 1)} {item.unit}/dia
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid min-h-44 place-items-center text-center">
                <div>
                  <Clock3 className="mx-auto size-7 text-muted-foreground" />
                  <p className="mt-3 text-sm font-semibold">
                    Capacidade ainda não configurada
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Defina a capacidade por categoria em Configurações.
                  </p>
                  <Button variant="outline" size="sm" className="mt-4" asChild>
                    <a href="/configuracoes">Configurar capacidade</a>
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
