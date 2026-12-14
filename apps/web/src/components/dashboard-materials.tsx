"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import Link from "next/link";
import { ArrowUpRight, FileSpreadsheet, FileText, Layers3 } from "lucide-react";
import { toast } from "sonner";
import { productCategoryLabels } from "@expertex/shared";
import { api, formatNumber } from "@/lib/api";
import {
  allMaterialRows,
  exportMaterialRows,
  materialUnitLabel,
  type MaterialOverview,
  type MaterialTotal,
} from "@/lib/material-sales";
import { ConfigurableTable } from "@/components/configurable-table";
import { SearchableSelect } from "@/components/searchable-select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DataState } from "@/components/data-state";

export function DashboardMaterials({
  params,
  returnTo,
  search,
  onSearchChange,
  rankingUnit,
  onRankingUnitChange,
}: {
  params: URLSearchParams;
  returnTo: string;
  search: string;
  onSearchChange: (value: string) => void;
  rankingUnit: string;
  onRankingUnitChange: (value: string) => void;
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [exporting, setExporting] = useState("");
  const queryParams = useMemo(() => {
    const next = new URLSearchParams(params);
    next.set("search", search);
    next.set("page", String(page));
    next.set("pageSize", String(pageSize));
    if (rankingUnit) next.set("unit", rankingUnit);
    return next;
  }, [params, search, page, pageSize, rankingUnit]);
  const filterKey = params.toString() + search;
  useEffect(() => setPage(1), [filterKey]);
  const query = useQuery({
    queryKey: ["dashboard-materials", queryParams.toString()],
    queryFn: () =>
      api<MaterialOverview>(`/dashboard/materials/overview?${queryParams}`),
  });
  const data = query.data;
  useEffect(() => {
    if (data && page > Math.max(1, Math.ceil(data.total / pageSize)))
      setPage(Math.max(1, Math.ceil(data.total / pageSize)));
  }, [data, page, pageSize]);
  const href = (row: MaterialTotal) => {
    const next = new URLSearchParams(params);
    next.set("materialId", row.materialId);
    next.set("unit", row.unit);
    next.set("returnTo", returnTo);
    return `/dashboard/materiais?${next}`;
  };
  const columns: ColumnDef<MaterialTotal>[] = [
    {
      id: "material",
      header: "Material",
      cell: ({ row }) => (
        <Link
          href={href(row.original)}
          className="block font-medium text-primary hover:underline"
        >
          <span className="block font-mono text-xs text-muted-foreground">
            {row.original.code}
          </span>
          {row.original.material}
        </Link>
      ),
    },
    {
      id: "quantity",
      header: "Total vendido",
      cell: ({ row }) => (
        <span className="block text-right font-semibold tabular-nums">
          {formatNumber(row.original.quantity, 3)}{" "}
          {materialUnitLabel(row.original.unit)}
        </span>
      ),
    },
    {
      id: "unit",
      header: "Unidade",
      accessorKey: "unit",
      cell: ({ row }) => materialUnitLabel(row.original.unit),
    },
    {
      id: "orders",
      header: "Vendas / OPs",
      cell: ({ row }) => (
        <span className="block text-right tabular-nums">
          {row.original.orders}
        </span>
      ),
    },
    {
      id: "products",
      header: "Produtos",
      cell: ({ row }) => (
        <span className="block text-right tabular-nums">
          {row.original.products}
        </span>
      ),
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => (
        <Button asChild size="sm" variant="ghost">
          <Link href={href(row.original)}>
            Analítico <ArrowUpRight className="size-3.5" />
          </Link>
        </Button>
      ),
    },
  ];
  const exportData = async (type: "xlsx" | "pdf") => {
    setExporting(type);
    try {
      const rows = await allMaterialRows<MaterialTotal>(
        "/dashboard/materials/overview",
        queryParams,
      );
      await exportMaterialRows(
        type,
        "Materiais vendidos",
        `${params.get("dateField") === "completion" ? "Finalização" : "Prazo"} de ${params.get("from")} a ${params.get("to")} · Categorias: ${
          params
            .get("categories")
            ?.split(",")
            .map(
              (category) =>
                productCategoryLabels[
                  category as keyof typeof productCategoryLabels
                ],
            )
            .join(", ") || "Todas"
        }`,
        [
          { label: "Código", width: 22 },
          { label: "Material", width: 100 },
          { label: "Quantidade", width: 34, align: "right" },
          { label: "Unidade", width: 22 },
          { label: "Vendas / OPs", width: 32, align: "right" },
          { label: "Produtos", width: 30, align: "right" },
        ],
        rows.map((row) => [
          row.code,
          row.material,
          row.quantity,
          materialUnitLabel(row.unit),
          row.orders,
          row.products,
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Materiais vendidos</h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Quantidade de material registrada nos itens das OPs do período,
            conforme o prazo ou a finalização selecionados. Pedidos arquivados e
            itens cancelados são excluídos.
          </p>
        </div>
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
      </div>
      <div className="flex flex-wrap gap-3" role="status">
        <Card className="min-w-44 flex-1 gap-0 py-0">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              Materiais no período
            </p>
            <p className="mt-2 text-2xl font-bold tabular-nums">
              {formatNumber(data?.summary.materials ?? 0)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {data?.summary.orders ?? 0} vendas / OPs com materiais
            </p>
          </CardContent>
        </Card>
        {data?.units.map((row) => (
          <Card key={row.unit} className="min-w-44 flex-1 gap-0 py-0">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">
                {row.unit === "M"
                  ? "Metragem total vendida"
                  : `Total vendido em ${materialUnitLabel(row.unit)}`}
              </p>
              <p className="mt-2 text-2xl font-bold tabular-nums">
                {formatNumber(row.quantity, 3)}{" "}
                <span className="text-base">{materialUnitLabel(row.unit)}</span>
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {row.materials} {row.materials === 1 ? "material" : "materiais"}{" "}
                · {row.orders} vendas / OPs
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <ConfigurableTable
            listKey="dashboard-material-sales"
            columns={columns}
            data={data?.items ?? []}
            total={data?.total ?? 0}
            page={page}
            pageSize={pageSize}
            search={search}
            onSearchChange={onSearchChange}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
            loading={query.isLoading}
            error={query.isError}
            toolbar={
              <p className="text-xs text-muted-foreground">
                Totais por material e unidade
              </p>
            }
          />
        </div>
        <Card className="min-w-0">
          <CardHeader className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Layers3 className="size-4 text-primary" /> Top 10 materiais
              </CardTitle>
              <CardDescription className="mt-1">
                Maior quantidade vendida na mesma unidade, em ordem decrescente.
                Clique para conferir as vendas.
              </CardDescription>
            </div>
            <SearchableSelect
              label="Unidade do ranking"
              value={data?.rankingUnit ?? rankingUnit}
              onValueChange={onRankingUnitChange}
              options={(data?.units ?? []).map((row) => ({
                value: row.unit,
                label: row.unit === "M" ? "Metros (m)" : row.unit,
              }))}
              disabled={!data?.units.length}
              className="w-full sm:w-44"
            />
          </CardHeader>
          <CardContent>
            {query.isError ? (
              <DataState
                type="error"
                action={{
                  label: "Tentar novamente",
                  onClick: () => query.refetch(),
                }}
              />
            ) : !data?.top.length ? (
              <p className="py-6 text-sm text-muted-foreground">
                {query.isLoading
                  ? "Carregando materiais…"
                  : "Nenhuma venda de material com estes filtros."}
              </p>
            ) : (
              <ol className="divide-y">
                {data.top.map((row, index) => (
                  <li key={`${row.materialId}-${row.unit}`}>
                    <Link
                      href={href(row)}
                      className="flex min-h-12 items-center gap-3 rounded-md px-1 py-3 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="w-5 shrink-0 text-xs tabular-nums text-muted-foreground">
                        {index + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-sm font-medium">
                          {row.material}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {row.code} · {row.orders} vendas / OPs
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums">
                        {formatNumber(row.quantity, 3)}{" "}
                        {materialUnitLabel(row.unit)}
                      </span>
                      <ArrowUpRight className="size-4 shrink-0 text-primary" />
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>
      <p className="text-xs text-muted-foreground">
        Unidades diferentes permanecem separadas. O mesmo material pode ter mais
        de uma linha quando foi registrado com unidades diferentes.
      </p>
    </div>
  );
}
