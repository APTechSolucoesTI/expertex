"use client";

import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Activity,
  ArrowRight,
  CalendarClock,
  FileSpreadsheet,
  FileText,
  Settings2,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { api, formatDate, formatNumber } from "@/lib/api";
import { createExpertexPdf } from "@/lib/pdf-report";
import type { CapacityPoint, ProductionCapacityData, User } from "@/lib/types";
import { ConfigurableTable } from "@/components/configurable-table";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ProductionCapacityChart({
  data,
  detailsHref,
}: {
  data: ProductionCapacityData | null;
  detailsHref: (metric: string, extras?: Record<string, string>) => string;
}) {
  const [analytic, setAnalytic] = useState(false);
  const [initialWindow, setInitialWindow] = useState({ from: "", to: "" });
  const user = useQuery({
    queryKey: ["me"],
    queryFn: () => api<User>("/auth/me"),
  });
  const canConfigure = user.data?.permissions.includes("settings:view");
  const canExport = user.data?.permissions.includes("reports:export");
  const openAnalytic = (point?: CapacityPoint) => {
    setInitialWindow({ from: point?.date ?? "", to: point?.endDate ?? "" });
    setAnalytic(true);
  };
  return (
    <Card className="min-w-0 shadow-card">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2 text-base">
            <Activity className="size-4 text-primary" />
            Capacidade × produção
          </CardTitle>
          <CardDescription>
            O que a fábrica consegue produzir, o que está previsto e o que foi
            concluído.
          </CardDescription>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {canConfigure && (
            <Button variant="ghost" size="sm" asChild>
              <Link href="/configuracoes">
                <Settings2 className="size-4" />
                Configurar
              </Link>
            </Button>
          )}
          {data && (
            <Button variant="outline" size="sm" onClick={() => openAnalytic()}>
              Analítico
              <ArrowRight className="size-4" />
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {!data ? (
          <div className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-muted/20 p-5 text-center">
            <CalendarClock className="size-7 text-primary" />
            <p className="text-sm font-semibold">
              Defina o ritmo diário da sua fábrica
            </p>
            <p className="max-w-lg text-sm text-muted-foreground">
              Cadastre um limite geral de produção por dia e os dias de trabalho
              em Configurações. Exceções permitem ajustar feriados, paradas e
              turnos extras.
            </p>
            {canConfigure && (
              <Button asChild size="sm">
                <Link href="/configuracoes">Configurar capacidade</Link>
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                {
                  label: "Capacidade padrão",
                  value: `${formatNumber(data.dailyCapacity, 3)} ${data.unit}/dia`,
                  detail: "Nos dias de trabalho",
                },
                {
                  label: "Carga prevista",
                  value:
                    data.utilization === null
                      ? "Sem capacidade"
                      : `${formatNumber(data.utilization, 1)}%`,
                  detail: `${formatNumber(data.summary.planned, 3)} ${data.unit} pelo prazo das OPs`,
                },
                {
                  label: "Produção concluída",
                  value: `${formatNumber(data.summary.produced, 3)} ${data.unit}`,
                  detail: "Pela data real de conclusão",
                },
                {
                  label: "Dias sobrecarregados",
                  value: formatNumber(data.summary.overloadedDays),
                  detail: `${formatNumber(data.summary.excess, 3)} ${data.unit} acima do limite diário`,
                  danger: data.summary.overloadedDays > 0,
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="min-w-0 rounded-lg border bg-muted/20 p-3"
                >
                  <p className="text-xs text-muted-foreground">{item.label}</p>
                  <p
                    className={`mt-2 break-words text-xl font-semibold tabular-nums ${item.danger ? "text-destructive" : ""}`}
                  >
                    {item.value}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                {data.grouping === "day"
                  ? "Visão diária"
                  : data.grouping === "week"
                    ? "Totais por semana"
                    : "Totais por mês"}{" "}
                · {data.unit} · {data.summary.exceptionDays}{" "}
                {data.summary.exceptionDays === 1
                  ? "dia com exceção"
                  : "dias com exceção"}
              </span>
              <span>
                Filtros do painel aplicados às OPs; capacidade é da fábrica
                inteira.
              </span>
            </div>
            <div
              className="h-80 min-w-0"
              role="img"
              aria-label={`Comparação de capacidade com produção. ${formatNumber(data.summary.planned, 3)} ${data.unit} previstos, ${formatNumber(data.summary.produced, 3)} concluídos e ${data.summary.overloadedDays} dias acima do limite. Consulte o Analítico para os valores acessíveis por dia.`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  accessibilityLayer
                  data={data.points}
                  margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
                  onClick={(event) => {
                    const point = data.points[Number(event.activeIndex)];
                    if (point) openAnalytic(point);
                  }}
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="var(--border)"
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="date"
                    minTickGap={24}
                    tick={{ fontSize: 11 }}
                    tickFormatter={(value: string) =>
                      data.grouping === "month"
                        ? value.slice(0, 7).split("-").reverse().join("/")
                        : formatDate(value).slice(0, 5)
                    }
                  />
                  <YAxis
                    width={52}
                    tick={{ fontSize: 11 }}
                    tickFormatter={(value: number) => formatNumber(value, 1)}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 8,
                      borderColor: "var(--border)",
                      background: "var(--popover)",
                      color: "var(--popover-foreground)",
                      fontSize: 12,
                    }}
                    labelFormatter={(label, payload) => {
                      const point = payload?.[0]?.payload as
                        CapacityPoint | undefined;
                      return `${formatDate(String(label))}${point && point.endDate !== point.date ? ` — ${formatDate(point.endDate)}` : ""}${point?.exception ? " · Com exceção" : ""}`;
                    }}
                    formatter={(value) =>
                      `${formatNumber(Number(value), 3)} ${data.unit}`
                    }
                  />
                  <Legend
                    iconType="plainline"
                    wrapperStyle={{ fontSize: 12 }}
                  />
                  <Line
                    dataKey="capacity"
                    name="Capacidade disponível"
                    type="stepAfter"
                    stroke="var(--muted-foreground)"
                    strokeDasharray="6 4"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    dataKey="planned"
                    name="Previsto nas OPs"
                    stroke="var(--primary)"
                    strokeWidth={2.5}
                    dot={data.points.length === 1}
                    activeDot={{ r: 5 }}
                    isAnimationActive={false}
                  />
                  <Line
                    dataKey="produced"
                    name="Produção concluída"
                    stroke="var(--chart-2)"
                    strokeWidth={2.5}
                    dot={data.points.length === 1}
                    activeDot={{ r: 5 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2 rounded-lg border bg-muted/20 p-3 text-xs leading-relaxed text-muted-foreground">
              <p>
                Produção própria, sem cancelados. Previsto = quantidade integral
                no prazo do item/OP. Concluído = quantidade integral na data de
                conclusão registrada, no fuso de São Paulo. Não é faturamento
                nem apontamento parcial por turno.
              </p>
              <p>
                A linha de capacidade usa o padrão atual e as exceções. Semanas
                e meses somam os dias do intervalo, mas a sobrecarga é calculada
                dia a dia.
              </p>
              {data.excludedUnitItems > 0 && (
                <p>
                  {data.excludedUnitItems} itens com outra unidade não entram
                  nesta comparação.
                </p>
              )}
              {data.missingCompletionDateItems > 0 && (
                <p>
                  {data.missingCompletionDateItems} itens concluídos sem data
                  confiável não entram no realizado.
                </p>
              )}
              {data.summary.planned === 0 && data.summary.produced === 0 && (
                <p className="font-medium text-foreground">
                  Nenhuma OP compatível com os filtros neste período.
                </p>
              )}
            </div>
          </>
        )}
      </CardContent>
      {data && analytic && (
        <CapacityAnalytic
          data={data}
          initialWindow={initialWindow}
          detailsHref={detailsHref}
          canExport={!!canExport}
          onClose={() => setAnalytic(false)}
        />
      )}
    </Card>
  );
}

function CapacityAnalytic({
  data,
  initialWindow,
  detailsHref,
  canExport,
  onClose,
}: {
  data: ProductionCapacityData;
  initialWindow: { from: string; to: string };
  detailsHref: (metric: string, extras?: Record<string, string>) => string;
  canExport: boolean;
  onClose: () => void;
}) {
  const [from, setFrom] = useState(initialWindow.from);
  const [to, setTo] = useState(initialWindow.to);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [exporting, setExporting] = useState(false);
  const rows = data.daily.filter(
    (row) =>
      (!from || row.date >= from) &&
      (!to || row.date <= to) &&
      (!search ||
        `${formatDate(row.date)} ${row.exception ? "Exceção" : "Padrão"} ${row.excess > 0 ? "Sobrecarga" : ""}`
          .toLocaleLowerCase("pt-BR")
          .includes(search.toLocaleLowerCase("pt-BR"))),
  );
  const validPage = Math.min(
    page,
    Math.max(1, Math.ceil(rows.length / pageSize)),
  );
  const columns = useMemo<ColumnDef<CapacityPoint>[]>(
    () => [
      {
        id: "date",
        header: "Data",
        cell: ({ row }) => formatDate(row.original.date),
      },
      {
        id: "capacity",
        header: `Capacidade (${data.unit})`,
        cell: ({ row }) => (
          <div className="text-right tabular-nums">
            {formatNumber(row.original.capacity, 3)}
          </div>
        ),
      },
      {
        id: "planned",
        header: "Previsto nas OPs",
        cell: ({ row }) => (
          <div className="text-right">
            <Link
              className="text-primary underline underline-offset-4"
              href={detailsHref("capacityPlanned", {
                from: row.original.date,
                to: row.original.date,
              })}
            >
              {formatNumber(row.original.planned, 3)}
            </Link>
          </div>
        ),
      },
      {
        id: "produced",
        header: "Concluído",
        cell: ({ row }) => (
          <div className="text-right">
            <Link
              className="text-primary underline underline-offset-4"
              href={detailsHref("capacityProduced", {
                from: row.original.date,
                to: row.original.date,
              })}
            >
              {formatNumber(row.original.produced, 3)}
            </Link>
          </div>
        ),
      },
      {
        id: "excess",
        header: "Acima da capacidade",
        cell: ({ row }) => (
          <div
            className={`text-right tabular-nums ${row.original.excess > 0 ? "font-semibold text-destructive" : "text-muted-foreground"}`}
          >
            {formatNumber(row.original.excess, 3)}
            {row.original.excess > 0 && " · Sobrecarga"}
          </div>
        ),
      },
      {
        id: "exception",
        header: "Referência",
        cell: ({ row }) =>
          row.original.exception ? "Exceção do dia" : "Padrão / calendário",
      },
    ],
    [data.unit, detailsHref],
  );
  const exportData = async (type: "xlsx" | "pdf") => {
    setExporting(true);
    try {
      const values = rows.map((row) => [
        formatDate(row.date),
        row.capacity,
        row.planned,
        row.produced,
        row.excess,
        row.exception ? "Exceção" : "Padrão",
      ]);
      const headers = [
        "Data",
        `Capacidade (${data.unit})`,
        "Previsto",
        "Concluído",
        "Sobrecarga",
        "Referência",
      ];
      if (type === "xlsx") {
        const XLSX = await import("xlsx");
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet([headers, ...values]);
        ws["!cols"] = headers.map(() => ({ wch: 22 }));
        XLSX.utils.book_append_sheet(wb, ws, "Capacidade diária");
        XLSX.writeFile(wb, "expertex-capacidade-diaria.xlsx");
      } else {
        const report = await createExpertexPdf({
          title: "Capacidade e produção",
          subtitle: `Produção própria em ${data.unit} · referência atual de ${formatNumber(data.dailyCapacity, 3)} ${data.unit}/dia`,
          reference: "CAPACIDADE",
          orientation: "landscape",
        });
        report.section("Comparativo diário");
        report.table(
          headers.map((label) => ({ label, width: 42 })),
          values,
        );
        report.save("expertex-capacidade-diaria.pdf");
      }
      toast.success("Analítico exportado.");
    } catch {
      toast.error("Não foi possível exportar o analítico. Tente novamente.");
    } finally {
      setExporting(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="flex max-h-[95dvh] w-[calc(100vw-1rem)] max-w-none flex-col overflow-hidden sm:max-w-[calc(100vw-3rem)]">
        <DialogHeader>
          <DialogTitle>Analítico de capacidade e produção</DialogTitle>
          <DialogDescription>
            Comparação dia a dia. Clique em Previsto ou Concluído para abrir as
            OPs relacionadas. Exportações consideram as datas e a busca abaixo.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 space-y-4 overflow-y-auto">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="analytic-capacity-from">Data ≥</Label>
              <Input
                id="analytic-capacity-from"
                type="date"
                value={from}
                max={to || undefined}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="analytic-capacity-to">Data ≤</Label>
              <Input
                id="analytic-capacity-to"
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => {
                  setTo(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <Button
              variant="ghost"
              onClick={() => {
                setFrom("");
                setTo("");
                setSearch("");
                setPage(1);
              }}
            >
              Limpar filtros
            </Button>
            {canExport && (
              <div className="flex flex-wrap gap-2 sm:ml-auto">
                <Button
                  variant="outline"
                  disabled={exporting || !rows.length}
                  onClick={() => exportData("xlsx")}
                >
                  <FileSpreadsheet className="size-4" />
                  Excel
                </Button>
                <Button
                  variant="outline"
                  disabled={exporting || !rows.length}
                  onClick={() => exportData("pdf")}
                >
                  <FileText className="size-4" />
                  PDF
                </Button>
              </div>
            )}
          </div>
          <ConfigurableTable
            listKey="capacity-daily-analytic"
            columns={columns}
            data={rows.slice((validPage - 1) * pageSize, validPage * pageSize)}
            total={rows.length}
            page={validPage}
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
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
