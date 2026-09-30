"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  FileSpreadsheet,
  Import,
  Info,
  Loader2,
  Upload,
  XCircle,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { api, formatDate } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { DataState, LoadingState } from "@/components/data-state";
import { StatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
type Issue = {
  id: string;
  sheet: string;
  rowNumber?: number;
  field?: string;
  severity: "ERROR" | "WARNING" | "INFO";
  code: string;
  message: string;
  rawValue?: string;
};
type ImportJob = {
  id: string;
  fileName: string;
  status: string;
  totalRows: number;
  importedRows: number;
  createdAt: string;
  completedAt?: string;
  issues?: Issue[];
  preview?: {
    stats: {
      sheets: string[];
      customers: number;
      products: number;
      orderLines: number;
      blinds: number;
      errors: number;
      warnings: number;
      info: number;
    };
  };
  _count?: { issues: number };
};
export default function ImportsPage() {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ImportJob | null>(null);
  const qc = useQueryClient();
  const jobs = useQuery({
    queryKey: ["imports"],
    queryFn: () => api<ImportJob[]>("/imports"),
  });
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const data = new FormData();
      data.append("file", file);
      return api<ImportJob>("/imports/preview", { method: "POST", body: data });
    },
    onSuccess: (data) => {
      setPreview(data);
      toast.success("Planilha analisada. Revise os avisos antes de confirmar.");
      qc.invalidateQueries({ queryKey: ["imports"] });
    },
    onError: (error) => toast.error(error.message),
  });
  const confirmImport = useMutation({
    mutationFn: (id: string) =>
      api<ImportJob>(`/imports/${id}/confirm`, { method: "POST" }),
    onSuccess: (data) => {
      setPreview(data);
      toast.success(`${data.importedRows} linhas importadas com sucesso.`);
      qc.invalidateQueries({ queryKey: ["imports"] });
    },
    onError: (error) => toast.error(error.message),
  });
  return (
    <>
      <PageHeader
        title="Importação do legado"
        description="Valide a planilha, revise inconsistências e importe tudo com rastreabilidade."
        icon={Import}
      />
      <div className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="text-base">
              1. Selecione a planilha XLSX
            </CardTitle>
            <CardDescription>
              O arquivo é analisado antes de qualquer gravação no banco.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <button
              className="grid min-h-52 w-full place-items-center rounded-xl border-2 border-dashed border-input bg-muted/30 p-6 text-center transition hover:border-primary/50 hover:bg-secondary/40"
              onClick={() => input.current?.click()}
              disabled={upload.isPending}
            >
              <input
                ref={input}
                type="file"
                accept=".xlsx"
                className="hidden"
                onChange={(event) =>
                  event.target.files?.[0] &&
                  upload.mutate(event.target.files[0])
                }
              />
              {upload.isPending ? (
                <div>
                  <Loader2 className="mx-auto size-8 animate-spin text-primary" />
                  <p className="mt-3 text-sm font-semibold">
                    Lendo todas as abas…
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Clientes, produtos, lançamentos, persianas e fórmulas
                  </p>
                </div>
              ) : (
                <div>
                  <div className="mx-auto grid size-12 place-items-center rounded-full bg-secondary text-primary">
                    <Upload className="size-5" />
                  </div>
                  <p className="mt-4 text-sm font-semibold">
                    Clique para escolher o arquivo
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Planilha de apontamento de produção.xlsx · até 20 MB
                  </p>
                </div>
              )}
            </button>
          </CardContent>
        </Card>
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="text-base">Fluxo seguro</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {[
              "Detecção do layout e leitura",
              "Normalização e validação",
              "Preview de erros e avisos",
              "Confirmação transacional",
              "Relatório final e auditoria",
            ].map((step, index) => (
              <div key={step} className="flex gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-secondary font-mono text-[11px] font-bold text-secondary-foreground">
                  {index + 1}
                </span>
                <div>
                  <p className="text-sm font-medium">{step}</p>
                  <p className="text-xs text-muted-foreground">
                    {index === 2
                      ? "Nenhum merge ambíguo é feito automaticamente."
                      : "Dados ruins não interrompem linhas válidas."}
                  </p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
      {preview && (
        <Preview
          job={preview}
          confirming={confirmImport.isPending}
          onConfirm={() =>
            confirm(
              "Confirmar a importação? A operação será executada em transação e registrada na auditoria.",
            ) && confirmImport.mutate(preview.id)
          }
        />
      )}
      <section className="mt-8">
        <h2 className="mb-3 text-lg font-semibold">Histórico de importações</h2>
        {jobs.isLoading ? (
          <LoadingState />
        ) : jobs.data?.length ? (
          <Card className="overflow-hidden shadow-card">
            <div className="divide-y">
              {jobs.data.map((job) => (
                <div
                  key={job.id}
                  className="flex flex-wrap items-center gap-3 p-4"
                >
                  <FileSpreadsheet className="size-5 text-primary" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {job.fileName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(job.createdAt)} · {job.totalRows} linhas ·{" "}
                      {job._count?.issues ?? 0} apontamentos
                    </p>
                  </div>
                  <StatusBadge
                    status={
                      job.status === "COMPLETED"
                        ? "COMPLETED"
                        : job.status === "FAILED"
                          ? "OVERDUE"
                          : "DUE_SOON"
                    }
                    label={
                      job.status === "COMPLETED"
                        ? "Concluída"
                        : job.status === "FAILED"
                          ? "Falhou"
                          : job.status === "PROCESSING"
                            ? "Processando"
                            : "Revisão"
                    }
                  />
                </div>
              ))}
            </div>
          </Card>
        ) : (
          <DataState type="empty" title="Nenhuma importação executada" />
        )}
      </section>
    </>
  );
}
function Preview({
  job,
  confirming,
  onConfirm,
}: {
  job: ImportJob;
  confirming: boolean;
  onConfirm: () => void;
}) {
  const stats = job.preview?.stats;
  const errors = job.issues?.filter((i) => i.severity === "ERROR") ?? [];
  const warnings = job.issues?.filter((i) => i.severity === "WARNING") ?? [];
  const info = job.issues?.filter((i) => i.severity === "INFO") ?? [];
  return (
    <Card className="mt-5 shadow-card">
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileCheck2 className="size-5 text-primary" />
            Preview da importação
          </CardTitle>
          <CardDescription>{job.fileName}</CardDescription>
        </div>
        {job.status === "COMPLETED" ? (
          <StatusBadge status="COMPLETED" label="Importação concluída" />
        ) : (
          <Button disabled={!!errors.length || confirming} onClick={onConfirm}>
            {confirming ? (
              <>
                <Loader2 className="animate-spin" />
                Importando…
              </>
            ) : (
              <>
                <CheckCircle2 />
                Confirmar importação
              </>
            )}
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {stats && (
          <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ["Clientes", stats.customers],
              ["Produtos", stats.products],
              ["Linhas", stats.orderLines],
              ["Persianas", stats.blinds],
              ["Abas", stats.sheets.length],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-lg bg-muted p-3">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  {label}
                </p>
                <p className="mt-1 text-xl font-bold tabular">{value}</p>
              </div>
            ))}
          </div>
        )}
        {job.status === "PROCESSING" && (
          <Progress value={60} className="mb-5" />
        )}
        {errors.length > 0 && (
          <Alert variant="destructive" className="mb-4">
            <XCircle />
            <AlertTitle>{errors.length} erros bloqueantes</AlertTitle>
            <AlertDescription>
              Corrija as linhas indicadas na planilha antes de confirmar.
            </AlertDescription>
          </Alert>
        )}
        <Tabs defaultValue={errors.length ? "errors" : "warnings"}>
          <TabsList>
            <TabsTrigger value="errors">Erros ({errors.length})</TabsTrigger>
            <TabsTrigger value="warnings">
              Avisos ({warnings.length})
            </TabsTrigger>
            <TabsTrigger value="info">Informações ({info.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="errors">
            <IssueList issues={errors} />
          </TabsContent>
          <TabsContent value="warnings">
            <IssueList issues={warnings} />
          </TabsContent>
          <TabsContent value="info">
            <IssueList issues={info} />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
function IssueList({ issues }: { issues: Issue[] }) {
  if (!issues.length)
    return (
      <div className="mt-4 flex items-center gap-2 rounded-lg bg-[var(--success-bg)] p-4 text-sm text-[var(--success-text)]">
        <CheckCircle2 className="size-4" />
        Nenhum apontamento nesta categoria.
      </div>
    );
  return (
    <div className="mt-4 max-h-80 divide-y overflow-y-auto rounded-lg border">
      {issues.map((issue) => (
        <div key={issue.id} className="flex gap-3 p-3">
          <span className="mt-0.5">
            {issue.severity === "ERROR" ? (
              <XCircle className="size-4 text-destructive" />
            ) : issue.severity === "WARNING" ? (
              <AlertTriangle className="size-4 text-amber-600" />
            ) : (
              <Info className="size-4 text-blue-600" />
            )}
          </span>
          <div>
            <p className="text-xs font-semibold">
              {issue.sheet}
              {issue.rowNumber ? ` · linha ${issue.rowNumber}` : ""}
              {issue.field ? ` · ${issue.field}` : ""}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {issue.message}
            </p>
            {issue.rawValue && (
              <code className="mt-1 block text-[11px]">{issue.rawValue}</code>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
