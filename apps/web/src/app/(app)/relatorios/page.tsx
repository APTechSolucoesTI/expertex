"use client";
import { useQuery } from "@tanstack/react-query";
import { endOfMonth, format, startOfMonth } from "date-fns";
import {
  Download,
  FileBarChart,
  FileSpreadsheet,
  FileText,
  Loader2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { api, formatCurrency, formatNumber } from "@/lib/api";
import { createExpertexPdf } from "@/lib/pdf-report";
import type { DashboardData } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import { DataState, LoadingState } from "@/components/data-state";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DateFieldSelect } from "@/components/date-field-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
export default function ReportsPage() {
  const [from, setFrom] = useState(
    format(startOfMonth(new Date()), "yyyy-MM-dd"),
  );
  const [to, setTo] = useState(format(endOfMonth(new Date()), "yyyy-MM-dd"));
  const [dateField, setDateField] = useState<"due" | "completion">("due");
  const params = new URLSearchParams({ from, to, dateField });
  const periodLabel = dateField === "completion" ? "Finalização" : "Prazo";
  const [exporting, setExporting] = useState("");
  const query = useQuery({
    queryKey: ["reports", from, to, dateField],
    queryFn: () => api<DashboardData>(`/reports?${params}`),
  });
  const exportReport = async (type: "csv" | "xlsx" | "pdf") => {
    if (!query.data) return;
    setExporting(type);
    try {
      if (type === "csv") {
        const content = await api<string>(`/reports/export.csv?${params}`);
        download(
          new Blob(["\ufeff", content], { type: "text/csv;charset=utf-8" }),
          `expertex-${from}-${to}.csv`,
        );
      } else if (type === "xlsx") {
        const XLSX = await import("xlsx");
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(
          wb,
          XLSX.utils.aoa_to_sheet([
            ["Período por", periodLabel],
            ["Maior ou igual a", from],
            ["Menor ou igual a", to],
          ]),
          "Filtros",
        );
        XLSX.utils.book_append_sheet(
          wb,
          XLSX.utils.json_to_sheet(query.data.topProducts),
          "Produtos",
        );
        XLSX.utils.book_append_sheet(
          wb,
          XLSX.utils.json_to_sheet(query.data.topCustomers),
          "Clientes",
        );
        XLSX.utils.book_append_sheet(
          wb,
          XLSX.utils.json_to_sheet(query.data.topMaterials),
          "Materiais",
        );
        XLSX.writeFile(wb, `expertex-${from}-${to}.xlsx`);
      } else {
        const report = await createExpertexPdf({
          title: "Relatório de produção",
          subtitle: `${periodLabel} de ${from.split("-").reverse().join("/")} a ${to.split("-").reverse().join("/")}`,
          reference: "PCP",
        });
        report.section("Resumo do período");
        report.infoGrid([
          { label: "Ordens", value: formatNumber(query.data.cards.orders) },
          {
            label: "Quantidade prevista",
            value: formatNumber(query.data.cards.quantity, 1),
          },
          {
            label: "Quantidade entregue",
            value: formatNumber(query.data.cards.deliveredQuantity, 1),
          },
          {
            label: "Itens atrasados",
            value: formatNumber(query.data.cards.overdue),
          },
          {
            label: "Taxa no prazo",
            value: `${formatNumber(query.data.cards.onTimeRate, 1)}%`,
          },
          {
            label: "Valor produzido",
            value: formatCurrency(query.data.cards.productionValue),
          },
        ]);
        report.section("Produtos com maior volume");
        report.table(
          [
            { label: "Produto", width: 70 },
            { label: "Quantidade", width: 28, align: "right" },
            { label: "Itens atrasados", width: 28, align: "right" },
            { label: "Valor", width: 34, align: "right" },
          ],
          query.data.topProducts
            .slice(0, 20)
            .map((row) => [
              row.label,
              formatNumber(row.quantity, 1),
              formatNumber(row.delayedItems),
              formatCurrency(row.value),
            ]),
        );
        report.section("Clientes com maior volume");
        report.table(
          [
            { label: "Cliente", width: 70 },
            { label: "Ordens", width: 24, align: "right" },
            { label: "Quantidade", width: 28, align: "right" },
            { label: "Atrasos", width: 24, align: "right" },
            { label: "Valor", width: 34, align: "right" },
          ],
          query.data.topCustomers
            .slice(0, 20)
            .map((row) => [
              row.label,
              formatNumber(row.orders),
              formatNumber(row.quantity, 1),
              formatNumber(row.delayedItems),
              formatCurrency(row.value),
            ]),
        );
        report.save(`expertex-${from}-${to}.pdf`);
      }
      toast.success(`Relatório ${type.toUpperCase()} gerado.`);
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
      <PageHeader
        title="Relatórios"
        description="Produção, atrasos, prazos, produtos, materiais, clientes e faturamento."
        icon={FileBarChart}
      />
      <Card className="mb-5 shadow-card">
        <CardContent className="flex flex-col gap-4 p-4 lg:flex-row lg:items-end">
          <DateFieldSelect value={dateField} onChange={setDateField} />
          <div className="grid flex-1 gap-4 sm:grid-cols-2">
            <Field label={`${periodLabel} maior ou igual a`}>
              <Input
                type="date"
                aria-label={`${periodLabel} maior ou igual a`}
                max={to}
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </Field>
            <Field label={`${periodLabel} menor ou igual a`}>
              <Input
                type="date"
                aria-label={`${periodLabel} menor ou igual a`}
                min={from}
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </Field>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => exportReport("csv")}
              disabled={!!exporting}
            >
              {exporting === "csv" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Download />
              )}
              CSV
            </Button>
            <Button
              variant="outline"
              onClick={() => exportReport("xlsx")}
              disabled={!!exporting}
            >
              {exporting === "xlsx" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <FileSpreadsheet />
              )}
              XLSX
            </Button>
            <Button
              variant="outline"
              onClick={() => exportReport("pdf")}
              disabled={!!exporting}
            >
              {exporting === "pdf" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <FileText />
              )}
              PDF
            </Button>
          </div>
        </CardContent>
      </Card>
      {query.isLoading ? (
        <LoadingState />
      ) : query.isError ? (
        <DataState
          type="error"
          action={{ label: "Tentar novamente", onClick: () => query.refetch() }}
        />
      ) : (
        query.data && (
          <Tabs defaultValue="production">
            {query.data.cards.unallocatedValue > 0 && (
              <p className="mb-3 rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">
                {formatCurrency(query.data.cards.unallocatedValue)} vêm de
                pedidos com valor total sem distribuição. Os indicadores gerais
                são proporcionais às quantidades; esses valores não definem
                preços por produto.
              </p>
            )}
            <TabsList className="mb-4 h-auto w-full justify-start overflow-x-auto">
              <TabsTrigger value="production">Produção</TabsTrigger>
              <TabsTrigger value="delays">Atrasos e prazos</TabsTrigger>
              <TabsTrigger value="products">Produtos</TabsTrigger>
              <TabsTrigger value="materials">Materiais</TabsTrigger>
              <TabsTrigger value="customers">Clientes</TabsTrigger>
              <TabsTrigger value="billing">Faturamento</TabsTrigger>
            </TabsList>
            <TabsContent value="production">
              <MetricGrid data={query.data} />
              <RankCard
                title="Produção por mês"
                description="Quantidades produzidas, faturadas e pendentes"
                rows={query.data.monthly.map((row) => ({
                  label: row.month,
                  value: row.delivered,
                  detail: `${row.billed} faturados · ${row.pending} pendentes`,
                }))}
              />
            </TabsContent>
            <TabsContent value="delays">
              <div className="grid gap-4 sm:grid-cols-3">
                <Metric
                  title="Pedidos atrasados"
                  value={String(query.data.cards.overdue)}
                />
                <Metric
                  title="Vencendo em breve"
                  value={String(query.data.cards.dueSoon)}
                />
                <Metric
                  title="No prazo"
                  value={`${query.data.cards.onTimeRate.toFixed(1)}%`}
                />
              </div>
            </TabsContent>
            <TabsContent value="products">
              <RankCard
                title="Produtos mais vendidos"
                description="Ordenados por faturamento"
                rows={query.data.topProducts.map((row) => ({
                  label: row.label,
                  value: formatCurrency(row.value),
                  detail: `${formatNumber(row.quantity, 1)} itens`,
                }))}
              />
            </TabsContent>
            <TabsContent value="materials">
              <RankCard
                title="Materiais mais utilizados"
                description="Quantidade e número de pedidos"
                rows={query.data.topMaterials.map((row) => ({
                  label: row.label,
                  value: formatNumber(row.quantity, 2),
                  detail: `${row.orders} pedidos`,
                }))}
              />
            </TabsContent>
            <TabsContent value="customers">
              <RankCard
                title="Maiores clientes"
                description="Valor, quantidade e pedidos"
                rows={query.data.topCustomers.map((row) => ({
                  label: row.label,
                  value: formatCurrency(row.value),
                  detail: `${row.orders} pedidos · ${formatNumber(row.quantity, 1)} itens`,
                }))}
              />
            </TabsContent>
            <TabsContent value="billing">
              <div className="grid gap-4 sm:grid-cols-3">
                <Metric
                  title="Valor produzido"
                  value={formatCurrency(query.data.cards.productionValue)}
                />
                <Metric
                  title="Valor faturado"
                  value={formatCurrency(query.data.cards.billedValue)}
                />
                <Metric
                  title="Pendente"
                  value={formatCurrency(query.data.cards.pendingValue)}
                />
              </div>
            </TabsContent>
          </Tabs>
        )
      )}
    </>
  );
}
function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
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
function MetricGrid({ data }: { data: DashboardData }) {
  return (
    <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Metric title="Ordens" value={formatNumber(data.cards.orders)} />
      <Metric title="Quantidade" value={formatNumber(data.cards.quantity, 1)} />
      <Metric
        title="Valor em produção"
        value={formatCurrency(data.cards.productionValue)}
      />
      <Metric
        title="Terceirizados"
        value={formatNumber(data.cards.outsourced)}
      />
    </div>
  );
}
function Metric({ title, value }: { title: string; value: string }) {
  return (
    <Card className="shadow-card">
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">{title}</p>
        <p className="mt-2 text-2xl font-bold tabular">{value}</p>
      </CardContent>
    </Card>
  );
}
function RankCard({
  title,
  description,
  rows,
}: {
  title: string;
  description: string;
  rows: Array<{ label: string; value: string | number; detail: string }>;
}) {
  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="divide-y">
        {rows.map((row, index) => (
          <div
            key={`${row.label}-${index}`}
            className="flex items-center gap-4 py-3"
          >
            <span className="w-6 font-mono text-xs text-muted-foreground">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{row.label}</p>
              <p className="text-xs text-muted-foreground">{row.detail}</p>
            </div>
            <span className="text-sm font-semibold tabular">{row.value}</span>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
