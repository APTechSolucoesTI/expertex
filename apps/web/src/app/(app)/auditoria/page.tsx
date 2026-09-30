"use client";
import { useQuery } from "@tanstack/react-query";
import { History, Search } from "lucide-react";
import { useState } from "react";
import { api, formatDate } from "@/lib/api";
import type { ListResult } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import { DataState, LoadingState } from "@/components/data-state";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
type Audit = {
  id: string;
  action: string;
  entity: string;
  entityId?: string;
  oldValue?: unknown;
  newValue?: unknown;
  ipAddress?: string;
  createdAt: string;
  user?: { name: string; email: string };
};
export default function AuditPage() {
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["audit", search],
    queryFn: () =>
      api<ListResult<Audit>>(`/audit?search=${encodeURIComponent(search)}`),
  });
  return (
    <>
      <PageHeader
        title="Auditoria"
        description="Alterações críticas, autoria e valores anteriores/novos."
        icon={History}
      />
      <div className="relative mb-4 max-w-sm">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pl-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar ação ou entidade…"
        />
      </div>
      {query.isLoading ? (
        <LoadingState />
      ) : query.isError ? (
        <DataState type="error" />
      ) : query.data?.items.length ? (
        <Card className="overflow-hidden shadow-card">
          <div className="divide-y">
            {query.data.items.map((log) => (
              <div
                key={log.id}
                className="grid gap-2 p-4 sm:grid-cols-[160px_1fr_auto]"
              >
                <div>
                  <p className="text-xs font-semibold">
                    {log.user?.name ?? "Sistema"}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatDate(log.createdAt)}
                  </p>
                </div>
                <div>
                  <p className="text-sm">
                    <strong>{log.action}</strong> em {log.entity}
                    {log.entityId ? ` #${log.entityId.slice(0, 8)}` : ""}
                  </p>
                  {Boolean(log.oldValue || log.newValue) && (
                    <details className="mt-2 text-xs text-muted-foreground">
                      <summary className="cursor-pointer">
                        Ver alterações
                      </summary>
                      <pre className="mt-2 overflow-auto rounded bg-muted p-2 text-[10px]">
                        {JSON.stringify(
                          { anterior: log.oldValue, novo: log.newValue },
                          null,
                          2,
                        )}
                      </pre>
                    </details>
                  )}
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {log.ipAddress ?? "—"}
                </span>
              </div>
            ))}
          </div>
        </Card>
      ) : (
        <DataState type="empty" title="Nenhum evento registrado" />
      )}
    </>
  );
}
