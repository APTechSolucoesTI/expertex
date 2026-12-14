"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import Link from "next/link";
import { ArrowLeft, FileSpreadsheet, FileText, Layers3 } from "lucide-react";
import { productCategoryLabels } from "@expertex/shared";
import { toast } from "sonner";
import { api, formatDate, formatNumber } from "@/lib/api";
import {
  allMaterialRows,
  exportMaterialRows,
  materialUnitLabel,
  type MaterialSale,
  type MaterialSaleReport,
} from "@/lib/material-sales";
import { ConfigurableTable } from "@/components/configurable-table";
import { LoadingState } from "@/components/data-state";
import { DateFieldSelect } from "@/components/date-field-select";
import { MultiCombobox } from "@/components/multi-combobox";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";

export default function MaterialSalesPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <MaterialSalesContent />
    </Suspense>
  );
}

function MaterialSalesContent() {
  const searchParams = useSearchParams();
  const [from, setFrom] = useState(searchParams.get("from") ?? "");
  const [to, setTo] = useState(searchParams.get("to") ?? "");
  const [dateField, setDateField] = useState<"due" | "completion">(
    searchParams.get("dateField") === "completion" ? "completion" : "due",
  );
  const [categories, setCategories] = useState(
    searchParams.get("categories")?.split(",").filter(Boolean) ?? [],
  );
  const [search, setSearch] = useState(searchParams.get("search") ?? "");
  const [page, setPage] = useState(Number(searchParams.get("page")) || 1);
  const [pageSize, setPageSize] = useState(10);
  const [exporting, setExporting] = useState("");
  const returnTo = searchParams.get("returnTo");
  const dashboardHref = returnTo?.startsWith("/dashboard?")
    ? returnTo
    : "/dashboard?tab=materials";
  const params = useMemo(() => {
    const next = new URLSearchParams(searchParams);
    for (const key of [
      "from",
      "to",
      "categories",
      "page",
      "pageSize",
      "search",
      "dateField",
    ])
      next.delete(key);
    if (from) next.set("from", from);
    if (to) next.set("to", to);
    if (categories.length) next.set("categories", categories.join(","));
    next.set("dateField", dateField);
    next.set("search", search);
    next.set("page", String(page));
    next.set("pageSize", String(pageSize));
    return next;
  }, [searchParams, from, to, categories, dateField, search, page, pageSize]);
  useEffect(() => {
    const url = `/dashboard/materiais?${params}`;
    if (`${window.location.pathname}${window.location.search}` !== url)
      window.history.replaceState(window.history.state, "", url);
  }, [params]);
  const query = useQuery({
    queryKey: ["dashboard-material-sales", params.toString()],
    queryFn: () =>
      api<MaterialSaleReport>(`/dashboard/materials/sales?${params}`),
  });
  const data = query.data;
  useEffect(() => {
    if (data && page > Math.max(1, Math.ceil(data.total / pageSize)))
      setPage(Math.max(1, Math.ceil(data.total / pageSize)));
  }, [data, page, pageSize]);
  const columns: ColumnDef<MaterialSale>[] = [
    {
      id: "date",
      header: "Data de liberação",
      cell: ({ row }) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatDate(row.original.date)}
        </span>
      ),
    },
    {
      id: "orderNumber",
      header: "Venda / OP",
      cell: ({ row }) => (
        <Link
          href={`/pedidos/${row.original.orderId}?origem=pcp`}
          className="font-mono font-semibold text-primary hover:underline"
        >
          #{row.original.orderNumber}
        </Link>
      ),
    },
    { id: "customer", header: "Cliente", accessorKey: "customer" },
    {
      id: "material",
      header: "Material",
      cell: ({ row }) => (
        <span>
          <span className="block font-mono text-xs text-muted-foreground">
            {row.original.code}
          </span>
          {row.original.material}
        </span>
      ),
    },
    { id: "product", header: "Produto", accessorKey: "product" },
    {
      id: "category",
      header: "Categoria",
      cell: ({ row }) =>
        productCategoryLabels[
          row.original.category as keyof typeof productCategoryLabels
        ] ?? row.original.category,
    },
    {
      id: "quantity",
      header: "Quantidade vendida",
      cell: ({ row }) => (
        <span className="block text-right font-semibold tabular-nums">
          {formatNumber(row.original.quantity, 3)}
        </span>
      ),
    },
    {
      id: "unit",
      header: "Unidade",
      cell: ({ row }) => materialUnitLabel(row.original.unit),
    },
    {
      id: "dueDate",
      header: "Prazo",
      cell: ({ row }) => (
        <span className="whitespace-nowrap">
          {formatDate(row.original.dueDate)}
        </span>
      ),
    },
    {
      id: "completedAt",
      header: "Finalização da OP",
      cell: ({ row }) =>
        row.original.completedAt
          ? formatDate(row.original.completedAt)
          : "Não finalizada / sem data",
    },
  ];
  const exportData = async (type: "xlsx" | "pdf") => {
    setExporting(type);
    try {
      const rows = await allMaterialRows<MaterialSale>(
        "/dashboard/materials/sales",
        params,
      );
      await exportMaterialRows(
        type,
        "Vendas por material",
        `${dateField === "completion" ? "Finalização" : "Prazo"} de ${from || "início"} a ${to || "hoje"} · Categorias: ${categories.map((category) => productCategoryLabels[category as keyof typeof productCategoryLabels]).join(", ") || "Todas"} · ${data?.units.map((row) => `${formatNumber(row.quantity, 3)} ${materialUnitLabel(row.unit)}`).join(" · ") ?? ""}`,
        [
          { label: "Liberação", width: 24 },
          { label: "Venda / OP", width: 25 },
          { label: "Material", width: 55 },
          { label: "Produto", width: 55 },
          { label: "Categoria", width: 28 },
          { label: "Quantidade", width: 27, align: "right" },
          { label: "Unidade", width: 20 },
          { label: "Prazo", width: 24 },
        ],
        rows.map((row) => [
          formatDate(row.date),
          row.orderNumber,
          `${row.code} · ${row.material}`,
          row.product,
          productCategoryLabels[
            row.category as keyof typeof productCategoryLabels
          ] ?? row.category,
          row.quantity,
          materialUnitLabel(row.unit),
          formatDate(row.dueDate),
        ]),
      );
      toast.success("Relatório exportado.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Falha ao exportar.",
      );
    } finally {
      setExporting("");
    }
  };
  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-3 -ml-2">
        <Link href={dashboardHref}>
          <ArrowLeft className="size-4" /> Voltar a Materiais
        </Link>
      </Button>
      <PageHeader
        title="Vendas por material"
        description="Confira os itens das vendas / OPs que compõem o total do material. A data de liberação identifica o registro da venda; o período segue o critério selecionado."
        icon={Layers3}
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
      <div className="mb-4 flex flex-wrap gap-3" role="status">
        <Card className="min-w-40 flex-1 gap-0 py-0">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Vendas / OPs</p>
            <p className="mt-2 text-2xl font-bold">{data?.orders ?? 0}</p>
            <p className="text-xs text-muted-foreground">
              {data?.total ?? 0} itens com o material
            </p>
          </CardContent>
        </Card>
        {data?.units.map((row) => (
          <Card key={row.unit} className="min-w-40 flex-1 gap-0 py-0">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">
                Total vendido em {materialUnitLabel(row.unit)}
              </p>
              <p className="mt-2 text-2xl font-bold tabular-nums">
                {formatNumber(row.quantity, 3)} {materialUnitLabel(row.unit)}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
      <section className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4 shadow-card">
        <DateFieldSelect
          value={dateField}
          onChange={(value) => {
            setDateField(value);
            setPage(1);
          }}
        />
        <div className="space-y-1">
          <label htmlFor="material-report-from" className="text-xs font-medium">
            Data maior ou igual a
          </label>
          <Input
            id="material-report-from"
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => {
              setFrom(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="material-report-to" className="text-xs font-medium">
            Data menor ou igual a
          </label>
          <Input
            id="material-report-to"
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => {
              setTo(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <MultiCombobox
          label="Categorias do relatório"
          options={Object.entries(productCategoryLabels).map(
            ([value, label]) => ({ value, label }),
          )}
          value={categories}
          onChange={(value) => {
            setCategories(value);
            setPage(1);
          }}
        />
      </section>
      <ConfigurableTable
        listKey="material-sales-report"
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
          <span className="text-xs text-muted-foreground">
            Quantidades dos materiais nos itens das OPs
          </span>
        }
      />
    </>
  );
}
