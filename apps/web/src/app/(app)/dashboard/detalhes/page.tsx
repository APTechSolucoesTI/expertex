"use client";

import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { format } from "date-fns";
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Boxes,
  FileSpreadsheet,
  FileText,
  FilterX,
  PackageCheck,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Suspense,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react";
import { toast } from "sonner";
import { ConfigurableTable } from "@/components/configurable-table";
import { LoadingState } from "@/components/data-state";
import {
  MultiCombobox,
  type ComboboxOption,
} from "@/components/multi-combobox";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, formatCurrency, formatDate, formatNumber } from "@/lib/api";
import type {
  DashboardDrilldownData,
  DashboardDrilldownRow,
  DashboardFilterOptions,
} from "@/lib/types";

const metricInfo: Record<string, { title: string; description: string }> = {
  all: {
    title: "Base analítica da produção",
    description:
      "Todos os itens que compõem os indicadores do período selecionado.",
  },
  production: {
    title: "Carteira para entregar",
    description:
      "Itens liberados, em produção ou terceirizados que ainda exigem acompanhamento.",
  },
  overdue: {
    title: "Carteira vencida",
    description: "Itens em aberto cujo prazo de entrega já foi ultrapassado.",
  },
  late: {
    title: "Histórico de atrasos",
    description:
      "Itens abertos ou concluídos que ultrapassaram o prazo planejado.",
  },
  dueSoon: {
    title: "Entregas próximas do prazo",
    description: "Itens que precisam de atenção antes do vencimento.",
  },
  billed: {
    title: "Produção faturada",
    description: "Itens com quantidade total ou parcialmente faturada.",
  },
  pending: {
    title: "Saldo pendente de faturamento",
    description: "Itens que ainda possuem quantidade a faturar.",
  },
  ontime: {
    title: "Entregas realizadas no prazo",
    description: "Itens concluídos dentro do prazo planejado.",
  },
  outsourced: {
    title: "Produção terceirizada",
    description: "Itens enviados a parceiros externos e acompanhados pelo PCP.",
  },
  completed: {
    title: "Produção concluída",
    description: "Itens finalizados dentro do período analisado.",
  },
};

const categoryLabel: Record<string, string> = {
  CURTAIN: "Cortina",
  BLIND: "Persiana",
  HARDWARE: "Ferragem",
};
const categoryOptions: ComboboxOption[] = [
  { value: "CURTAIN", label: "Cortinas" },
  { value: "BLIND", label: "Persianas" },
  { value: "HARDWARE", label: "Ferragens" },
];
const statusOptions: ComboboxOption[] = [
  { value: "WAITING", label: "Aguardando" },
  { value: "RELEASED", label: "Liberado" },
  { value: "IN_PRODUCTION", label: "Em produção" },
  { value: "OUTSOURCED", label: "Terceirizado" },
  { value: "COMPLETED", label: "Concluído" },
  { value: "CANCELED", label: "Cancelado" },
];
const originOptions: ComboboxOption[] = [
  { value: "false", label: "Produção própria" },
  { value: "true", label: "Produção terceirizada" },
];
const splitValues = (value: string | null) =>
  (value ?? "").split(",").filter(Boolean);

const exportColumns = [
  "OS",
  "Cliente",
  "Produto",
  "Categoria",
  "Quantidade",
  "Faturado",
  "Saldo",
  "Liberação",
  "Prazo",
  "Status",
  "Situação do prazo",
  "Dias de atraso",
  "Terceirizado",
  "Valor unitário",
  "Valor total",
];

function rowToExport(row: DashboardDrilldownRow) {
  return [
    row.orderNumber,
    row.customer,
    row.product,
    categoryLabel[row.category] ?? row.category,
    row.quantity,
    row.billedQuantity,
    row.pendingQuantity,
    formatDate(row.releaseDate),
    formatDate(row.dueDate),
    row.status,
    row.deadlineStatus,
    row.delayDays,
    row.outsourced ? "Sim" : "Não",
    row.unitValue,
    row.totalValue,
  ];
}

export default function DashboardDetailsPage() {
  return (
    <Suspense fallback={<LoadingState rows={12} />}>
      <DashboardDetailsContent />
    </Suspense>
  );
}

function DashboardDetailsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const metric = searchParams.get("metric") ?? "all";
  const [from, setFrom] = useState(searchParams.get("from") ?? "");
  const [to, setTo] = useState(searchParams.get("to") ?? "");
  const [month, setMonth] = useState(searchParams.get("month") ?? "all");
  const [categories, setCategories] = useState(() =>
    splitValues(searchParams.get("categories") ?? searchParams.get("category")),
  );
  const [statuses, setStatuses] = useState(() =>
    splitValues(searchParams.get("statuses") ?? searchParams.get("status")),
  );
  const [customers, setCustomers] = useState(() =>
    splitValues(searchParams.get("customers")),
  );
  const [products, setProducts] = useState(() =>
    splitValues(searchParams.get("products")),
  );
  const [origins, setOrigins] = useState(() =>
    splitValues(searchParams.get("outsourced")),
  );
  const [search, setSearch] = useState(searchParams.get("search") ?? "");
  const deferredSearch = useDeferredValue(search);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [exporting, setExporting] = useState("");
  const info = metricInfo[metric] ?? metricInfo.all;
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

  const baseParams = useMemo(() => {
    const next = new URLSearchParams({ metric });
    if (from) next.set("from", from);
    if (to) next.set("to", to);
    if (month !== "all") next.set("month", month);
    if (categories.length) next.set("categories", categories.join(","));
    if (statuses.length) next.set("statuses", statuses.join(","));
    if (customers.length) next.set("customers", customers.join(","));
    if (products.length) next.set("products", products.join(","));
    if (origins.length === 1) next.set("outsourced", origins[0]);
    if (deferredSearch.trim()) next.set("search", deferredSearch.trim());
    return next;
  }, [
    categories,
    customers,
    deferredSearch,
    from,
    metric,
    month,
    origins,
    products,
    statuses,
    to,
  ]);

  const queryParams = useMemo(() => {
    const next = new URLSearchParams(baseParams);
    next.set("page", String(page));
    next.set("pageSize", String(pageSize));
    return next;
  }, [baseParams, page, pageSize]);

  useEffect(() => {
    router.replace(`/dashboard/detalhes?${baseParams}`, { scroll: false });
  }, [baseParams, router]);

  const query = useQuery({
    queryKey: ["dashboard-drilldown", queryParams.toString()],
    queryFn: () =>
      api<DashboardDrilldownData>(`/dashboard/drilldown?${queryParams}`),
    placeholderData: (previous) => previous,
  });

  const columns = useMemo<ColumnDef<DashboardDrilldownRow>[]>(
    () => [
      {
        id: "orderNumber",
        header: "OS",
        cell: ({ row }) => (
          <Link
            href={`/pedidos/${row.original.orderId}`}
            className="font-mono font-semibold text-primary hover:underline"
          >
            #{row.original.orderNumber}
          </Link>
        ),
      },
      {
        accessorKey: "customer",
        header: "Cliente",
        cell: ({ getValue }) => (
          <span
            className="block max-w-48 truncate font-medium"
            title={String(getValue())}
          >
            {String(getValue())}
          </span>
        ),
      },
      {
        accessorKey: "product",
        header: "Produto",
        cell: ({ getValue }) => (
          <span
            className="block min-w-56 max-w-80 truncate"
            title={String(getValue())}
          >
            {String(getValue())}
          </span>
        ),
      },
      {
        accessorKey: "category",
        header: "Categoria",
        cell: ({ getValue }) =>
          categoryLabel[String(getValue())] ?? String(getValue()),
      },
      {
        accessorKey: "quantity",
        header: "Quantidade",
        cell: ({ getValue }) => (
          <div className="text-right font-medium tabular">
            {formatNumber(Number(getValue()), 1)}
          </div>
        ),
      },
      {
        accessorKey: "billedQuantity",
        header: "Faturado",
        cell: ({ getValue }) => (
          <div className="text-right tabular">
            {formatNumber(Number(getValue()), 1)}
          </div>
        ),
      },
      {
        accessorKey: "pendingQuantity",
        header: "Saldo",
        cell: ({ getValue }) => (
          <div className="text-right font-semibold tabular">
            {formatNumber(Number(getValue()), 1)}
          </div>
        ),
      },
      {
        accessorKey: "dueDate",
        header: "Data prazo",
        cell: ({ row }) => (
          <div className="whitespace-nowrap">
            <p className="font-medium tabular">
              {formatDate(row.original.dueDate)}
            </p>
            {row.original.delayDays > 0 && (
              <p className="text-[10px] font-semibold text-red-600">
                {row.original.delayDays} dias de atraso
              </p>
            )}
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Produção",
        cell: ({ getValue }) => <StatusBadge status={String(getValue())} />,
      },
      {
        accessorKey: "deadlineStatus",
        header: "Situação",
        cell: ({ getValue }) => <StatusBadge status={String(getValue())} />,
      },
      {
        accessorKey: "billingStatus",
        header: "Faturamento",
        cell: ({ getValue }) => <StatusBadge status={String(getValue())} />,
      },
      {
        accessorKey: "outsourced",
        header: "Origem",
        cell: ({ getValue }) => (getValue() ? "Terceirizada" : "Própria"),
      },
      {
        accessorKey: "totalValue",
        header: "Valor",
        cell: ({ getValue }) => (
          <div className="text-right font-semibold tabular">
            {formatCurrency(Number(getValue()))}
          </div>
        ),
      },
    ],
    [],
  );

  const clearFilters = () => {
    setMonth("all");
    setCategories([]);
    setStatuses([]);
    setCustomers([]);
    setProducts([]);
    setOrigins([]);
    setSearch("");
    setPage(1);
  };

  const exportData = async (type: "xlsx" | "pdf") => {
    setExporting(type);
    try {
      const exportParams = new URLSearchParams(baseParams);
      exportParams.set("page", "1");
      exportParams.set("pageSize", "5000");
      const result = await api<DashboardDrilldownData>(
        `/dashboard/drilldown?${exportParams}`,
      );
      if (!result.items.length)
        throw new Error("Não há dados para exportar com os filtros atuais.");
      const filename = `expertex-${metric}-${format(new Date(), "yyyy-MM-dd")}`;
      if (type === "xlsx") {
        const XLSX = await import("xlsx");
        const workbook = XLSX.utils.book_new();
        const worksheet = XLSX.utils.aoa_to_sheet([
          exportColumns,
          ...result.items.map(rowToExport),
        ]);
        worksheet["!cols"] = [
          { wch: 12 },
          { wch: 28 },
          { wch: 42 },
          { wch: 14 },
          { wch: 12 },
          { wch: 12 },
          { wch: 12 },
          { wch: 13 },
          { wch: 13 },
          { wch: 18 },
          { wch: 18 },
          { wch: 14 },
          { wch: 14 },
          { wch: 16 },
          { wch: 16 },
        ];
        worksheet["!autofilter"] = { ref: `A1:O${result.items.length + 1}` };
        XLSX.utils.book_append_sheet(workbook, worksheet, "Análise PCP");
        XLSX.writeFile(workbook, `${filename}.xlsx`);
      } else {
        const { jsPDF } = await import("jspdf");
        const doc = new jsPDF({
          orientation: "landscape",
          unit: "mm",
          format: "a4",
        });
        const pageWidth = doc.internal.pageSize.getWidth();
        const drawHeader = () => {
          doc.setFillColor(13, 43, 94);
          doc.rect(0, 0, pageWidth, 22, "F");
          doc.setTextColor(255, 255, 255);
          doc.setFontSize(15);
          doc.text(`Expertex — ${info.title}`, 10, 10);
          doc.setFontSize(7);
          doc.text(
            `${result.total} registros · ${from || "início"} a ${to || "hoje"}`,
            10,
            16,
          );
          doc.setTextColor(17, 24, 39);
        };
        drawHeader();
        const headers = [
          "OS",
          "Cliente",
          "Produto",
          "Qtd.",
          "Fat.",
          "Prazo",
          "Status",
          "Atraso",
          "Valor",
        ];
        const widths = [15, 38, 70, 14, 14, 22, 28, 17, 28];
        let y = 30;
        const drawTableHeader = () => {
          doc.setFillColor(233, 246, 249);
          doc.rect(10, y - 4, 246, 7, "F");
          doc.setFontSize(6.5);
          doc.setFont("helvetica", "bold");
          let x = 11;
          headers.forEach((header, index) => {
            doc.text(header, x, y);
            x += widths[index];
          });
          doc.setFont("helvetica", "normal");
          y += 6;
        };
        drawTableHeader();
        result.items.forEach((row) => {
          if (y > 193) {
            doc.addPage();
            drawHeader();
            y = 30;
            drawTableHeader();
          }
          const values = [
            row.orderNumber,
            row.customer.slice(0, 22),
            row.product.slice(0, 40),
            formatNumber(row.quantity, 1),
            formatNumber(row.billedQuantity, 1),
            formatDate(row.dueDate),
            row.status,
            row.delayDays ? `${row.delayDays} dias` : "—",
            formatCurrency(row.totalValue),
          ];
          doc.setFontSize(6.2);
          let x = 11;
          values.forEach((value, index) => {
            doc.text(String(value), x, y, { maxWidth: widths[index] - 2 });
            x += widths[index];
          });
          doc.setDrawColor(228, 231, 236);
          doc.line(10, y + 2, 256, y + 2);
          y += 6;
        });
        doc.save(`${filename}.pdf`);
      }
      toast.success(
        `${result.total} registros exportados em ${type.toUpperCase()}.`,
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Falha ao exportar a análise.",
      );
    } finally {
      setExporting("");
    }
  };

  const data = query.data;
  return (
    <>
      <div className="mb-4">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link href="/dashboard">
            <ArrowLeft className="size-4" /> Voltar ao dashboard
          </Link>
        </Button>
      </div>
      <PageHeader
        title={info.title}
        description={`${info.description} Use os filtros, personalize as colunas e exporte a visão completa.`}
        icon={FileSpreadsheet}
        action={
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!!exporting || !data?.total}
              onClick={() => exportData("xlsx")}
            >
              <FileSpreadsheet className="size-4" /> Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!!exporting || !data?.total}
              onClick={() => exportData("pdf")}
            >
              <FileText className="size-4" /> PDF
            </Button>
          </div>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <SummaryCard
          label="Registros"
          value={formatNumber(data?.total ?? 0)}
          icon={Boxes}
        />
        <SummaryCard
          label="Quantidade"
          value={formatNumber(data?.summary.quantity ?? 0, 1)}
          icon={PackageCheck}
        />
        <SummaryCard
          label="Faturado"
          value={formatNumber(data?.summary.billedQuantity ?? 0, 1)}
          icon={Banknote}
        />
        <SummaryCard
          label="Valor da carteira"
          value={formatCurrency(data?.summary.value ?? 0)}
          icon={Banknote}
        />
        <SummaryCard
          label="Valor em risco"
          value={formatCurrency(data?.summary.atRiskValue ?? 0)}
          icon={AlertTriangle}
          danger
        />
      </div>

      <ConfigurableTable
        listKey={`dashboard-drilldown-${metric}`}
        columns={columns}
        data={data?.items ?? []}
        total={data?.total ?? 0}
        page={page}
        pageSize={pageSize}
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        loading={query.isLoading}
        error={query.isError}
        toolbar={
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <Input
              aria-label="Data inicial"
              type="date"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                setPage(1);
              }}
              className="h-9 w-36"
            />
            <Input
              aria-label="Data final"
              type="date"
              value={to}
              onChange={(event) => {
                setTo(event.target.value);
                setPage(1);
              }}
              className="h-9 w-36"
            />
            <Input
              aria-label="Mês do prazo"
              type="month"
              value={month === "all" ? "" : month}
              onChange={(event) => {
                setMonth(event.target.value || "all");
                setPage(1);
              }}
              className="h-9 w-40"
            />
            <MultiCombobox
              label="Clientes"
              searchPlaceholder="Buscar cliente…"
              options={customerOptions}
              value={customers}
              onChange={(value) => {
                setCustomers(value);
                setPage(1);
              }}
              disabled={filterOptionsQuery.isLoading}
              className="w-44"
            />
            <MultiCombobox
              label="Produtos"
              searchPlaceholder="Buscar produto ou SKU…"
              options={productOptions}
              value={products}
              onChange={(value) => {
                setProducts(value);
                setPage(1);
              }}
              disabled={filterOptionsQuery.isLoading}
              className="w-48"
            />
            <MultiCombobox
              label="Categorias"
              options={categoryOptions}
              value={categories}
              onChange={(value) => {
                setCategories(value);
                setPage(1);
              }}
              className="w-36"
            />
            <MultiCombobox
              label="Status"
              options={statusOptions}
              value={statuses}
              onChange={(value) => {
                setStatuses(value);
                setPage(1);
              }}
              className="w-40"
            />
            <MultiCombobox
              label="Origem"
              options={originOptions}
              value={origins}
              onChange={(value) => {
                setOrigins(value);
                setPage(1);
              }}
              className="w-36"
            />
            <Button
              variant="ghost"
              size="sm"
              className="h-9"
              onClick={clearFilters}
            >
              <FilterX className="size-4" /> Limpar
            </Button>
          </div>
        }
      />
    </>
  );
}

function SummaryCard({
  label,
  value,
  icon: Icon,
  danger = false,
}: {
  label: string;
  value: string;
  icon: typeof Boxes;
  danger?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-lg border bg-card p-3 shadow-card">
      <span
        className={`grid size-9 shrink-0 place-items-center rounded-md ${danger ? "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300" : "bg-secondary text-secondary-foreground"}`}
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </p>
        <p className="truncate text-base font-bold tabular" title={value}>
          {value}
        </p>
      </div>
    </div>
  );
}
