"use client";

import { useQuery } from "@tanstack/react-query";
import { productCategoryLabels, statusLabels } from "@expertex/shared";
import {
  endOfMonth,
  format,
  startOfMonth,
  startOfYear,
  subDays,
  subMonths,
  subYears,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Boxes,
  CalendarRange,
  ChartNoAxesCombined,
  CircleGauge,
  Clock3,
  Download,
  Factory,
  FileSpreadsheet,
  FileText,
  FilterX,
  PackageCheck,
  SlidersHorizontal,
  TrendingDown,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import {
  useDashboardFilters,
  dashboardFilterQuery,
  type DashboardFilterState,
} from "@/hooks/use-dashboard-filters";
import { DateFieldSelect } from "@/components/date-field-select";
import { api, formatCurrency, formatNumber } from "@/lib/api";
import { createExpertexPdf } from "@/lib/pdf-report";
import type { DashboardData, DashboardFilterOptions } from "@/lib/types";
import { DataState, LoadingState } from "@/components/data-state";
import {
  MultiCombobox,
  type ComboboxOption,
} from "@/components/multi-combobox";
import { PageHeader } from "@/components/page-header";
import { CatalogPicker } from "@/components/catalog-picker";
import { DashboardMaterials } from "@/components/dashboard-materials";
import { ProductionCapacityChart } from "@/components/production-capacity-chart";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const statusLabel: Record<string, string> = statusLabels;
const categoryLabel: Record<string, string> = productCategoryLabels;
const statusOptions: ComboboxOption[] = Object.entries(statusLabels).map(
  ([value, label]) => ({ value, label }),
);
const originOptions: ComboboxOption[] = [
  { value: "false", label: "Produção própria" },
  { value: "true", label: "Produção terceirizada" },
];
const colors = [
  "#1686a7",
  "#0d2b5e",
  "#00a7b5",
  "#eab308",
  "#667085",
  "#e7000b",
];
const chartTooltip = {
  borderRadius: 8,
  borderColor: "var(--border)",
  background: "var(--popover)",
  color: "var(--popover-foreground)",
  fontSize: 12,
};

function periodRange(period: string) {
  const to = new Date();
  if (period === "month") return { from: startOfMonth(to), to: endOfMonth(to) };
  if (period === "quarter") return { from: subMonths(startOfMonth(to), 2), to };
  if (period === "year") return { from: startOfYear(to), to };
  if (period === "12months") return { from: subMonths(to, 11), to };
  if (period === "all") return { from: subYears(to, 5), to };
  return { from: subDays(to, Number(period)), to };
}

const monthLabel = (value: unknown) =>
  format(new Date(`${String(value)}-02T12:00:00`), "MMM/yy", { locale: ptBR });

export default function DashboardPage() {
  const defaults = useMemo<DashboardFilterState>(() => {
    const range = periodRange("all");
    return {
      dateRange: {
        from: format(range.from, "yyyy-MM-dd"),
        to: format(range.to, "yyyy-MM-dd"),
        preset: "all",
      },
      dateField: "due",
      categories: [],
      statuses: [],
      origins: [],
      customers: [],
      products: [],
      materialId: "",
      materialLabel: "",
      materialSearch: "",
      materialUnit: "",
      tab: "executive",
    };
  }, []);
  const { filters, setFilters, ready } = useDashboardFilters(defaults);
  const {
    dateRange,
    dateField,
    categories,
    statuses,
    origins,
    customers,
    products,
  } = filters;
  const setDateRange = (dateRange: DashboardFilterState["dateRange"]) =>
    setFilters((previous) => ({ ...previous, dateRange }));
  const setCategories = (categories: string[]) =>
    setFilters((previous) => ({ ...previous, categories }));
  const setStatuses = (statuses: string[]) =>
    setFilters((previous) => ({ ...previous, statuses }));
  const setOrigins = (origins: string[]) =>
    setFilters((previous) => ({ ...previous, origins }));
  const setCustomers = (customers: string[]) =>
    setFilters((previous) => ({ ...previous, customers }));
  const setProducts = (products: string[]) =>
    setFilters((previous) => ({ ...previous, products }));
  const [exporting, setExporting] = useState("");
  const from = new Date(`${dateRange.from}T12:00:00`);
  const to = new Date(`${dateRange.to}T12:00:00`);
  const filterOptionsQuery = useQuery({
    queryKey: ["dashboard-filter-options"],
    queryFn: () => api<DashboardFilterOptions>("/dashboard/filter-options"),
    staleTime: 5 * 60 * 1000,
  });
  const customerOptions = useMemo<ComboboxOption[]>(
    () =>
      (filterOptionsQuery.data?.customers ?? []).map((customer) => ({
        value: customer.id,
        label: customer.name,
        description: [customer.code, customer.tradeName]
          .filter(Boolean)
          .join(" · "),
      })),
    [filterOptionsQuery.data],
  );
  const productOptions = useMemo<ComboboxOption[]>(
    () =>
      (filterOptionsQuery.data?.products ?? []).map((product) => ({
        value: product.id,
        label: product.description,
        description: `${product.sku} · ${categoryLabel[product.category] ?? product.category}`,
      })),
    [filterOptionsQuery.data],
  );
  const params = useMemo(() => {
    const next = new URLSearchParams({
      from: dateRange.from,
      to: dateRange.to,
      dateField,
    });
    if (categories.length) next.set("categories", categories.join(","));
    if (statuses.length) next.set("statuses", statuses.join(","));
    if (customers.length) next.set("customers", customers.join(","));
    if (products.length) next.set("products", products.join(","));
    if (origins.length === 1) next.set("outsourced", origins[0]);
    return next;
  }, [
    categories,
    customers,
    dateRange,
    dateField,
    origins,
    products,
    statuses,
  ]);
  const query = useQuery({
    queryKey: ["dashboard-premium", params.toString()],
    queryFn: () => api<DashboardData>(`/dashboard/overview?${params}`),
    enabled: ready,
  });
  const detailsHref = (metric: string, extras?: Record<string, string>) => {
    const next = new URLSearchParams(params);
    next.set("metric", metric);
    next.set("returnTo", `/dashboard?${dashboardFilterQuery(filters)}`);
    Object.entries(extras ?? {}).forEach(([key, value]) =>
      next.set(key, value),
    );
    return `/dashboard/detalhes?${next}`;
  };

  const exportDashboard = async (type: "xlsx" | "pdf") => {
    if (!query.data) return;
    setExporting(type);
    try {
      if (type === "xlsx") {
        const XLSX = await import("xlsx");
        const wb = XLSX.utils.book_new();
        const summary = [
          ["Indicador", "Valor"],
          ["Ordens", query.data.cards.orders],
          ["Quantidade prevista", query.data.cards.quantity],
          ["Quantidade entregue", query.data.cards.deliveredQuantity],
          ["Quantidade faturada", query.data.cards.billedQuantity],
          ["Itens atrasados", query.data.cards.overdue],
          ["Taxa de atraso", query.data.cards.lateRate / 100],
          ["Entregue no prazo", query.data.cards.onTimeRate / 100],
          ["Valor produzido", query.data.cards.productionValue],
          ["Valor faturado", query.data.cards.billedValue],
          ["Valor em risco", query.data.cards.atRiskValue],
        ];
        const wsSummary = XLSX.utils.aoa_to_sheet(summary);
        wsSummary["!cols"] = [{ wch: 28 }, { wch: 18 }];
        XLSX.utils.book_append_sheet(wb, wsSummary, "Resumo");
        XLSX.utils.book_append_sheet(
          wb,
          XLSX.utils.json_to_sheet(
            query.data.monthly.map((row) => ({
              Mês: row.month,
              Ordens: row.orders,
              Previsto: row.scheduled,
              Entregue: row.delivered,
              Faturado: row.billed,
              Pendente: row.pending,
              Atrasado: row.overdue,
              "Taxa de atraso": row.lateRate / 100,
              "Valor produzido": row.productionValue,
              "Valor faturado": row.billedValue,
            })),
          ),
          "Evolução mensal",
        );
        XLSX.utils.book_append_sheet(
          wb,
          XLSX.utils.json_to_sheet(query.data.delayedProducts),
          "Produtos com atraso",
        );
        XLSX.utils.book_append_sheet(
          wb,
          XLSX.utils.json_to_sheet(query.data.delayedCustomers),
          "Clientes e atrasos",
        );
        XLSX.writeFile(
          wb,
          `dashboard-expertex-${format(new Date(), "yyyy-MM-dd")}.xlsx`,
        );
      } else {
        const report = await createExpertexPdf({
          title: "Painel executivo de PCP",
          subtitle: `${dateField === "completion" ? "Finalização" : "Prazo"} de ${format(from, "dd/MM/yyyy")} a ${format(to, "dd/MM/yyyy")}`,
          reference: "DASHBOARD",
          orientation: "landscape",
        });
        report.section("Resumo executivo");
        report.infoGrid(
          [
            { label: "Ordens", value: formatNumber(query.data.cards.orders) },
            {
              label: "Previsto",
              value: formatNumber(query.data.cards.quantity, 1),
            },
            {
              label: "Entregue",
              value: formatNumber(query.data.cards.deliveredQuantity, 1),
            },
            {
              label: "Faturado",
              value: formatNumber(query.data.cards.billedQuantity, 1),
            },
            {
              label: "Atrasados",
              value: formatNumber(query.data.cards.overdue),
            },
            {
              label: "No prazo",
              value: `${formatNumber(query.data.cards.onTimeRate, 1)}%`,
            },
            {
              label: "Valor em risco",
              value: formatCurrency(query.data.cards.atRiskValue),
            },
            {
              label: "Ticket médio",
              value: formatCurrency(query.data.cards.averageTicket),
            },
          ],
          4,
        );
        report.section("Evolução mensal");
        report.table(
          [
            { label: "Mês", width: 28 },
            { label: "Ordens", width: 20, align: "right" },
            { label: "Previsto", width: 24, align: "right" },
            { label: "Entregue", width: 24, align: "right" },
            { label: "Faturado", width: 24, align: "right" },
            { label: "Atrasado", width: 24, align: "right" },
            { label: "Taxa", width: 22, align: "right" },
          ],
          query.data.monthly
            .slice(-18)
            .map((row) => [
              monthLabel(row.month),
              formatNumber(row.orders),
              formatNumber(row.scheduled, 1),
              formatNumber(row.delivered, 1),
              formatNumber(row.billed, 1),
              formatNumber(row.overdue, 1),
              `${formatNumber(row.lateRate, 1)}%`,
            ]),
        );
        report.save(
          `dashboard-expertex-${format(new Date(), "yyyy-MM-dd")}.pdf`,
        );
      }
      toast.success(`Dashboard exportado em ${type.toUpperCase()}.`);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Falha ao exportar o dashboard.",
      );
    } finally {
      setExporting("");
    }
  };

  return (
    <>
      <PageHeader
        title="Inteligência da produção"
        description="Indicadores de PCP, prazos, faturamento e risco operacional em uma visão executiva. Cada indicador abre seu detalhamento analítico."
        icon={ChartNoAxesCombined}
        action={
          filters.tab !== "materials" && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!!exporting || !query.data}
                onClick={() => exportDashboard("xlsx")}
              >
                <FileSpreadsheet className="size-4" /> Excel
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!!exporting || !query.data}
                onClick={() => exportDashboard("pdf")}
              >
                <FileText className="size-4" /> PDF
              </Button>
            </div>
          )
        }
      />

      <section className="mb-5 rounded-lg border bg-card p-3 shadow-card">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <span className="text-sm font-semibold">Categorias da operação</span>
          <MultiCombobox
            label="Categorias"
            value={categories}
            onChange={setCategories}
            options={Object.entries(categoryLabel).map(([value, label]) => ({
              value,
              label,
            }))}
            className="w-full sm:w-60"
          />
          <span className="text-xs text-muted-foreground">
            Selecione uma ou mais · sem seleção exibe todas
          </span>
        </div>
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <SlidersHorizontal className="size-4 text-primary" /> Filtros do
            painel
          </div>
          <span className="hidden text-[11px] text-muted-foreground sm:block">
            Combine quantos filtros precisar
          </span>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <DateFieldSelect
            value={dateField}
            onChange={(dateField) =>
              setFilters((previous) => ({ ...previous, dateField }))
            }
          />
          <DateRangeFilter value={dateRange} onChange={setDateRange} />
          {filters.tab === "materials" && (
            <div className="flex max-w-full items-center gap-1">
              <CatalogPicker
                resource="materials"
                endpoint="/dashboard/materials/options"
                label="Material do dashboard"
                placeholder="Todos os materiais"
                value={filters.materialId}
                onValueChange={(materialId) =>
                  setFilters((previous) => ({ ...previous, materialId }))
                }
                onSelectOption={(option) =>
                  setFilters((previous) => ({
                    ...previous,
                    materialLabel: option.label,
                  }))
                }
                initial={
                  filters.materialId
                    ? {
                        value: filters.materialId,
                        label: filters.materialLabel || "Material selecionado",
                      }
                    : null
                }
              />
              {filters.materialId && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Limpar material"
                  onClick={() =>
                    setFilters((previous) => ({
                      ...previous,
                      materialId: "",
                      materialLabel: "",
                    }))
                  }
                >
                  <FilterX className="size-4" />
                </Button>
              )}
            </div>
          )}
          <MultiCombobox
            label="Clientes"
            searchPlaceholder="Buscar cliente…"
            options={customerOptions}
            value={customers}
            onChange={setCustomers}
            disabled={filterOptionsQuery.isLoading}
            className="w-48"
          />
          <MultiCombobox
            label="Produtos"
            searchPlaceholder="Buscar produto ou SKU…"
            options={productOptions}
            value={products}
            onChange={setProducts}
            disabled={filterOptionsQuery.isLoading}
            className="w-52"
          />
          <MultiCombobox
            label="Status"
            options={statusOptions}
            value={statuses}
            onChange={setStatuses}
            className="w-44"
          />
          <MultiCombobox
            label="Origem"
            options={originOptions}
            value={origins}
            onChange={setOrigins}
            className="w-40"
          />
          {(categories.length +
            statuses.length +
            origins.length +
            customers.length +
            products.length >
            0 ||
            dateRange.preset === "custom" ||
            dateField === "completion" ||
            (filters.tab === "materials" &&
              (filters.materialId || filters.materialSearch))) && (
            <Button
              variant="ghost"
              size="sm"
              className="h-9 text-muted-foreground"
              onClick={() => {
                setFilters({ ...defaults, tab: filters.tab });
              }}
            >
              <FilterX className="size-4" /> Limpar filtros
            </Button>
          )}
        </div>
      </section>

      {!ready || query.isLoading ? (
        <LoadingState rows={12} />
      ) : query.isError ? (
        <DataState
          type="error"
          action={{ label: "Tentar novamente", onClick: () => query.refetch() }}
        />
      ) : query.data ? (
        <>
          {query.data.financialAccess === false && (
            <p className="mb-4 text-sm text-muted-foreground">
              Valores financeiros restritos ao seu perfil.
            </p>
          )}
          {query.data.cards.unallocatedValue > 0 && (
            <p className="mb-4 rounded-lg border bg-card p-3 text-sm text-muted-foreground">
              {formatCurrency(query.data.cards.unallocatedValue)} dos
              indicadores gerais vêm de pedidos sem distribuição. O
              acompanhamento financeiro é proporcional às quantidades; esses
              valores não definem preços por produto.
            </p>
          )}
          <DashboardContent
            data={query.data}
            detailsHref={detailsHref}
            dateField={dateField}
            materialsContent={
              <DashboardMaterials
                params={
                  new URLSearchParams({
                    ...Object.fromEntries(params),
                    ...(filters.materialId
                      ? { materialId: filters.materialId }
                      : {}),
                  })
                }
                returnTo={`/dashboard?${dashboardFilterQuery(filters)}`}
                search={filters.materialSearch}
                onSearchChange={(materialSearch) =>
                  setFilters((previous) => ({ ...previous, materialSearch }))
                }
                rankingUnit={filters.materialUnit}
                onRankingUnitChange={(materialUnit) =>
                  setFilters((previous) => ({ ...previous, materialUnit }))
                }
              />
            }
            quantityUnit={
              categories.length === 1 && categories[0] === "HARDWARE"
                ? "m"
                : "peças"
            }
            tab={filters.tab}
            onTabChange={(tab) =>
              setFilters((previous) => ({ ...previous, tab }))
            }
          />
        </>
      ) : null}
    </>
  );
}

function DateRangeFilter({
  value,
  onChange,
}: {
  value: { from: string; to: string; preset: string };
  onChange: (value: { from: string; to: string; preset: string }) => void;
}) {
  const presets = [
    { value: "month", label: "Este mês" },
    { value: "quarter", label: "Últimos 3 meses" },
    { value: "year", label: "Este ano" },
    { value: "12months", label: "Últimos 12 meses" },
    { value: "all", label: "Últimos 5 anos" },
  ];
  const selectPreset = (preset: string) => {
    const range = periodRange(preset);
    onChange({
      from: format(range.from, "yyyy-MM-dd"),
      to: format(range.to, "yyyy-MM-dd"),
      preset,
    });
  };
  const shortDate = (date: string) =>
    format(new Date(`${date}T12:00:00`), "dd/MM/yy");
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className="h-9 min-w-52 justify-start gap-2 bg-background px-3 text-xs font-medium"
        >
          <CalendarRange className="size-4 text-primary" />
          {shortDate(value.from)} — {shortDate(value.to)}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[min(420px,calc(100vw-2rem))] p-0"
      >
        <div className="border-b px-4 py-3">
          <p className="text-sm font-semibold">Período de análise</p>
          <p className="text-xs text-muted-foreground">
            Use um atalho ou informe as datas exatas.
          </p>
        </div>
        <div className="grid gap-4 p-4 sm:grid-cols-[140px_1fr]">
          <div className="space-y-1">
            {presets.map((preset) => (
              <Button
                key={preset.value}
                variant={value.preset === preset.value ? "secondary" : "ghost"}
                size="sm"
                className="w-full justify-start text-xs"
                onClick={() => selectPreset(preset.value)}
              >
                {preset.label}
              </Button>
            ))}
          </div>
          <div className="space-y-3 border-t pt-4 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
            <div className="space-y-1.5">
              <label htmlFor="dashboard-from" className="text-xs font-semibold">
                Data inicial (maior ou igual)
              </label>
              <Input
                id="dashboard-from"
                type="date"
                value={value.from}
                max={value.to}
                onChange={(event) =>
                  event.target.value &&
                  onChange({
                    ...value,
                    from: event.target.value,
                    preset: "custom",
                  })
                }
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="dashboard-to" className="text-xs font-semibold">
                Data final (menor ou igual)
              </label>
              <Input
                id="dashboard-to"
                type="date"
                value={value.to}
                min={value.from}
                onChange={(event) =>
                  event.target.value &&
                  onChange({
                    ...value,
                    to: event.target.value,
                    preset: "custom",
                  })
                }
              />
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function DashboardContent({
  data,
  detailsHref,
  tab,
  onTabChange,
  dateField,
  quantityUnit,
  materialsContent,
}: {
  data: DashboardData;
  detailsHref: (metric: string, extras?: Record<string, string>) => string;
  tab: string;
  onTabChange: (tab: string) => void;
  dateField: string;
  quantityUnit: string;
  materialsContent: React.ReactNode;
}) {
  const cards = [
    {
      label: "Ordens no período",
      value: formatNumber(data.cards.orders),
      detail: `${formatNumber(data.cards.quantity, 3)} ${quantityUnit} previstos`,
      icon: Boxes,
      metric: "all",
    },
    {
      label: "Para entregar",
      value: formatNumber(data.cards.pendingDelivery, 3),
      detail: `${formatNumber(data.cards.dueSoon)} vencendo em breve`,
      icon: Factory,
      metric: "production",
    },
    {
      label: "Itens atrasados",
      value: formatNumber(data.cards.overdue),
      detail: `${formatNumber(data.cards.overdueQuantity, 3)} ${quantityUnit} · ${formatCurrency(data.cards.atRiskValue)}`,
      icon: AlertTriangle,
      metric: "overdue",
      tone: "danger",
    },
    {
      label: "Quantidade faturada",
      value: formatNumber(data.cards.billedQuantity, 3),
      detail: formatCurrency(data.cards.billedValue),
      icon: Banknote,
      metric: "billed",
    },
    {
      label: "Entregue no prazo",
      value: `${formatNumber(data.cards.onTimeRate, 1)}%`,
      detail: `${formatNumber(data.cards.deliveredQuantity, 3)} ${quantityUnit} concluídos`,
      icon: PackageCheck,
      metric: "ontime",
      tone: "success",
    },
    {
      label: "Taxa de atraso",
      value: `${formatNumber(data.cards.lateRate, 1)}%`,
      detail: `${formatNumber(data.cards.averageDelayDays, 1)} dias em média`,
      icon: TrendingDown,
      metric: "late",
      tone: data.cards.lateRate > 20 ? "danger" : undefined,
    },
    {
      label: "Valor produzido",
      value: formatCurrency(data.cards.productionValue),
      detail: `Ticket médio ${formatCurrency(data.cards.averageTicket)}`,
      icon: CircleGauge,
      metric: "all",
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
      {tab !== "materials" && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 2xl:grid-cols-8">
          {cards.map((card) => (
            <KpiCard
              key={card.label}
              {...card}
              href={detailsHref(card.metric)}
            />
          ))}
        </div>
      )}
      <Tabs value={tab} onValueChange={onTabChange} className="gap-4">
        <div className="border-b">
          <TabsList
            variant="line"
            className="grid w-full grid-cols-2 group-data-[orientation=horizontal]/tabs:h-auto sm:flex sm:w-fit"
          >
            <TabsTrigger className="h-10" value="executive">
              Visão executiva
            </TabsTrigger>
            <TabsTrigger className="h-10" value="delays">
              Prazos & atrasos
            </TabsTrigger>
            <TabsTrigger className="h-10" value="mix">
              Mix & clientes
            </TabsTrigger>
            <TabsTrigger className="h-10" value="materials">
              Materiais
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="executive" className="space-y-5">
          <ProductionCapacityChart
            data={data.productionCapacity}
            detailsHref={detailsHref}
          />
          <div className="grid gap-5 xl:grid-cols-2">
            <MonthlyBarCard
              title="Quantidade faturada por mês"
              description={
                dateField === "completion"
                  ? "Volume faturado por mês de finalização da OP"
                  : "Volume faturado no mês de prazo"
              }
              total={data.cards.billedQuantity}
              data={data.monthly}
              dataKey="billed"
              color="#1686a7"
              href={detailsHref("billed")}
            />
            <MonthlyBarCard
              title="Quantidade para entregar por mês"
              description={
                dateField === "completion"
                  ? "Carteira da seleção por mês de finalização"
                  : "Carteira ativa distribuída pelo prazo"
              }
              total={data.cards.pendingDelivery}
              data={data.monthly}
              dataKey="pending"
              color="#0d2b5e"
              href={detailsHref("production")}
            />
          </div>
          <div className="grid gap-5 xl:grid-cols-[1.65fr_1fr]">
            <ChartCard
              title="Planejado × entregue × faturado"
              description="Comparação mensal de volume para medir execução do PCP"
              href={detailsHref("all")}
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data.monthly}>
                  <CartesianGrid
                    vertical={false}
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                  />
                  <XAxis
                    dataKey="month"
                    tickFormatter={monthLabel}
                    tick={{ fontSize: 10 }}
                  />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip
                    contentStyle={chartTooltip}
                    labelFormatter={monthLabel}
                    formatter={(value) => formatNumber(Number(value), 1)}
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    dataKey="scheduled"
                    name="Previsto"
                    fill="#cbd5e1"
                    radius={[3, 3, 0, 0]}
                  />
                  <Bar
                    dataKey="delivered"
                    name="Entregue"
                    fill="#00a7b5"
                    radius={[3, 3, 0, 0]}
                  />
                  <Line
                    dataKey="billed"
                    name="Faturado"
                    stroke="#0d2b5e"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard
              title="Status da produção"
              description="Quantidade distribuída por etapa"
              href={detailsHref("all")}
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.status.map((item) => ({
                      ...item,
                      label: statusLabel[item.name] ?? item.name,
                    }))}
                    dataKey="value"
                    nameKey="label"
                    innerRadius={68}
                    outerRadius={100}
                    paddingAngle={2}
                  >
                    {data.status.map((_, index) => (
                      <Cell key={index} fill={colors[index % colors.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={chartTooltip}
                    formatter={(value) => formatNumber(Number(value), 1)}
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 10 }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
          <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
            <ChartCard
              title="Evolução financeira"
              description="Valor produzido, faturado e saldo mensal"
              href={detailsHref("pending")}
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data.monthly}>
                  <CartesianGrid
                    vertical={false}
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                  />
                  <XAxis
                    dataKey="month"
                    tickFormatter={monthLabel}
                    tick={{ fontSize: 10 }}
                  />
                  <YAxis
                    tick={{ fontSize: 10 }}
                    tickFormatter={(value) => `${Math.round(value / 1000)}k`}
                  />
                  <Tooltip
                    contentStyle={chartTooltip}
                    labelFormatter={monthLabel}
                    formatter={(value) => formatCurrency(Number(value))}
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    dataKey="productionValue"
                    name="Produzido"
                    fill="#a5dce6"
                    radius={[3, 3, 0, 0]}
                  />
                  <Line
                    dataKey="billedValue"
                    name="Faturado"
                    stroke="#0d2b5e"
                    strokeWidth={2.5}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </ChartCard>
            <AgingCard data={data.aging} href={detailsHref("overdue")} />
          </div>
        </TabsContent>

        <TabsContent value="delays" className="space-y-5">
          <div className="grid gap-5 xl:grid-cols-[1.65fr_1fr]">
            <ChartCard
              title="Atrasos por mês"
              description="Quantidade atrasada e taxa de atraso da carteira"
              href={detailsHref("late")}
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data.monthly}>
                  <CartesianGrid
                    vertical={false}
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                  />
                  <XAxis
                    dataKey="month"
                    tickFormatter={monthLabel}
                    tick={{ fontSize: 10 }}
                  />
                  <YAxis yAxisId="qty" tick={{ fontSize: 10 }} />
                  <YAxis
                    yAxisId="rate"
                    orientation="right"
                    domain={[0, 100]}
                    tick={{ fontSize: 10 }}
                    tickFormatter={(value) => `${value}%`}
                  />
                  <Tooltip
                    contentStyle={chartTooltip}
                    labelFormatter={monthLabel}
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    yAxisId="qty"
                    dataKey="overdue"
                    name="Atrasado"
                    fill="#ef4444"
                    radius={[3, 3, 0, 0]}
                  />
                  <Line
                    yAxisId="rate"
                    dataKey="lateRate"
                    name="Taxa de atraso"
                    stroke="#eab308"
                    strokeWidth={2.5}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </ChartCard>
            <AttentionCard
              rows={data.attention}
              href={detailsHref("overdue")}
            />
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            <ChartCard
              title="Produtos que mais atrasam"
              description="Ranking por quantidade atrasada"
              href={detailsHref("late")}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.delayedProducts}
                  layout="vertical"
                  margin={{ left: 12 }}
                >
                  <CartesianGrid
                    horizontal={false}
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                  />
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={150}
                    tick={{ fontSize: 10 }}
                    tickFormatter={(value) =>
                      value.length > 24 ? `${value.slice(0, 24)}…` : value
                    }
                  />
                  <Tooltip
                    contentStyle={chartTooltip}
                    formatter={(value) =>
                      `${formatNumber(Number(value), 1)} peças`
                    }
                  />
                  <Bar
                    dataKey="delayedQuantity"
                    name="Quantidade atrasada"
                    fill="#e7000b"
                    radius={[0, 4, 4, 0]}
                    maxBarSize={18}
                  />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <RankingCard
              title="Clientes com maior recorrência de atraso"
              description="Ocorrências e média de dias"
              rows={data.delayedCustomers.map((row) => ({
                label: row.label,
                value: `${formatNumber(row.delayedItems)} atrasos`,
                detail: `${formatNumber(row.averageDelayDays, 1)} dias em média · ${row.orders} OS`,
              }))}
              href={detailsHref("late")}
            />
          </div>
        </TabsContent>

        <TabsContent value="mix" className="space-y-5">
          <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
            <ChartCard
              title="Produtos por valor produzido"
              description="Top 10 do mix no período"
              href={detailsHref("all")}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.topProducts}
                  layout="vertical"
                  margin={{ left: 12 }}
                >
                  <CartesianGrid
                    horizontal={false}
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                  />
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={160}
                    tick={{ fontSize: 10 }}
                    tickFormatter={(value) =>
                      value.length > 26 ? `${value.slice(0, 26)}…` : value
                    }
                  />
                  <Tooltip
                    contentStyle={chartTooltip}
                    formatter={(value) => formatCurrency(Number(value))}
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
            </ChartCard>
            <ChartCard
              title="Produção por categoria"
              description="Participação de cortinas, persianas e ferragens"
              href={detailsHref("all")}
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.category.map((item) => ({
                      ...item,
                      label: categoryLabel[item.name] ?? item.name,
                    }))}
                    dataKey="value"
                    nameKey="label"
                    innerRadius={60}
                    outerRadius={98}
                    paddingAngle={2}
                  >
                    {data.category.map((_, index) => (
                      <Cell key={index} fill={colors[index % colors.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={chartTooltip}
                    formatter={(value) => formatNumber(Number(value), 1)}
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 10 }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            <RankingCard
              title="Maiores clientes"
              description="Valor, volume e quantidade de ordens"
              rows={data.topCustomers.map((row) => ({
                label: row.label,
                value: formatCurrency(row.value),
                detail: `${row.orders} OS · ${formatNumber(row.quantity, 1)} peças`,
              }))}
              href={detailsHref("all")}
            />
          </div>
        </TabsContent>
        <TabsContent value="materials">{materialsContent}</TabsContent>
      </Tabs>
    </div>
  );
}

function KpiCard({
  label,
  value,
  detail,
  icon: Icon,
  href,
  tone,
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof Boxes;
  href: string;
  tone?: string;
}) {
  const toneClass =
    tone === "danger"
      ? "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300"
      : tone === "success"
        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
        : "bg-secondary text-secondary-foreground";
  return (
    <Link
      href={href}
      className="group min-w-0 rounded-lg border bg-card p-4 shadow-card transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
    >
      <div className="flex items-start justify-between">
        <span
          className={`grid size-8 place-items-center rounded-md ${toneClass}`}
        >
          <Icon className="size-4" />
        </span>
        <ArrowRight className="size-3.5 text-muted-foreground opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
      </div>
      <p className="mt-4 truncate text-[10px] font-semibold uppercase tracking-[.12em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 truncate text-xl font-bold tabular">{value}</p>
      <p
        className="mt-1 truncate text-[11px] text-muted-foreground"
        title={detail}
      >
        {detail}
      </p>
    </Link>
  );
}

function MonthlyBarCard({
  title,
  description,
  total,
  data,
  dataKey,
  color,
  href,
}: {
  title: string;
  description: string;
  total: number;
  data: DashboardData["monthly"];
  dataKey: "billed" | "pending";
  color: string;
  href: string;
}) {
  return (
    <Card className="overflow-hidden shadow-card">
      <CardHeader className="grid-cols-[minmax(0,1fr)_auto] items-start gap-4 pb-2">
        <div className="min-w-0">
          <CardTitle className="text-base">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        <div className="shrink-0 self-start text-right">
          <p className="text-2xl font-bold tabular">{formatNumber(total, 1)}</p>
          <Link
            href={href}
            className="text-[11px] font-medium text-primary hover:underline"
          >
            Analítico
          </Link>
        </div>
      </CardHeader>
      <CardContent className="h-64 pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="month"
              tickFormatter={monthLabel}
              tick={{ fontSize: 10 }}
            />
            <YAxis hide />
            <Tooltip
              contentStyle={chartTooltip}
              labelFormatter={monthLabel}
              formatter={(value) => formatNumber(Number(value), 1)}
            />
            <Bar
              dataKey={dataKey}
              name="Quantidade"
              fill={color}
              radius={[4, 4, 0, 0]}
              maxBarSize={44}
              label={{
                position: "top",
                fontSize: 10,
                fill: "var(--foreground)",
              }}
            />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

function ChartCard({
  title,
  description,
  href,
  children,
}: {
  title: string;
  description: string;
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="shadow-card">
      <CardHeader className="grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
        <div className="min-w-0">
          <CardTitle className="text-base">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        <Button asChild variant="ghost" size="sm" className="shrink-0">
          <Link href={href}>
            Analítico <ArrowRight className="size-3.5" />
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="h-80">{children}</CardContent>
    </Card>
  );
}

function AgingCard({
  data,
  href,
}: {
  data: DashboardData["aging"];
  href: string;
}) {
  const max = Math.max(1, ...data.map((row) => row.quantity));
  return (
    <Card className="shadow-card">
      <CardHeader className="grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
        <div>
          <CardTitle className="text-base">
            Tempo de atraso dos pedidos
          </CardTitle>
          <CardDescription>
            Distribuição da carteira vencida por faixa de atraso
          </CardDescription>
        </div>
        <Clock3 className="size-5 text-muted-foreground" />
      </CardHeader>
      <CardContent className="space-y-4">
        {data.map((row, index) => (
          <div key={row.label}>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-medium">{row.label}</span>
              <span className="tabular text-muted-foreground">
                {formatNumber(row.quantity, 1)} peças ·{" "}
                {formatCurrency(row.value)}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.max(3, (row.quantity / max) * 100)}%`,
                  background: ["#facc15", "#fb923c", "#ef4444", "#991b1b"][
                    index
                  ],
                }}
              />
            </div>
          </div>
        ))}
        <Button asChild variant="outline" className="w-full">
          <Link href={href}>
            Ver analítico dos atrasos <ArrowRight className="size-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

function AttentionCard({
  rows,
  href,
}: {
  rows: DashboardData["attention"];
  href: string;
}) {
  return (
    <Card className="shadow-card">
      <CardHeader className="grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
        <div>
          <CardTitle className="text-base">Prioridade de hoje</CardTitle>
          <CardDescription>
            Itens mais críticos por atraso e valor
          </CardDescription>
        </div>
        <AlertTriangle className="size-5 text-red-500" />
      </CardHeader>
      <CardContent className="divide-y">
        {rows.slice(0, 6).map((row) => (
          <Link
            href={`/pedidos/${row.orderId}`}
            key={row.id}
            className="flex items-center gap-3 py-2.5 hover:text-primary"
          >
            <span className="w-12 font-mono text-[11px] font-semibold">
              #{row.orderNumber}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium">{row.customer}</p>
              <p className="truncate text-[11px] text-muted-foreground">
                {row.product}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold text-red-600">
                {row.delayDays} dias
              </p>
              <p className="text-[10px] text-muted-foreground">
                {row.valueScope === "ORDER_TOTAL"
                  ? "Valor no pedido"
                  : formatCurrency(row.totalValue)}
              </p>
            </div>
          </Link>
        ))}
        {!rows.length && (
          <DataState
            type="empty"
            title="Nenhum item crítico"
            description="A carteira não possui itens vencidos neste período."
          />
        )}
        <Button asChild variant="ghost" className="mt-2 w-full">
          <Link href={href}>
            Ver analítico completo <ArrowRight className="size-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

function RankingCard({
  title,
  description,
  rows,
  href,
  icon: Icon = Download,
}: {
  title: string;
  description: string;
  rows: Array<{ label: string; value: string; detail: string }>;
  href: string;
  icon?: typeof Download;
}) {
  return (
    <Card className="shadow-card">
      <CardHeader className="grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
        <div>
          <CardTitle className="text-base">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        <Icon className="size-5 text-muted-foreground" />
      </CardHeader>
      <CardContent className="divide-y">
        {rows.slice(0, 10).map((row, index) => (
          <div
            key={`${row.label}-${index}`}
            className="flex items-center gap-3 py-2.5"
          >
            <span className="w-6 font-mono text-[10px] text-muted-foreground">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold" title={row.label}>
                {row.label}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {row.detail}
              </p>
            </div>
            <span className="shrink-0 text-xs font-semibold tabular">
              {row.value}
            </span>
          </div>
        ))}
        {!rows.length && <DataState type="empty" />}
        <Button asChild variant="ghost" className="mt-2 w-full">
          <Link href={href}>
            Explorar analítico <ArrowRight className="size-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
