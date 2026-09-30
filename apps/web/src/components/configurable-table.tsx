"use client";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type VisibilityState,
} from "@tanstack/react-table";
import { ChevronLeft, ChevronRight, Search, Settings2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DataState, LoadingState } from "@/components/data-state";
import { ColumnSettingsDialog } from "@/components/column-settings-dialog";

export function ConfigurableTable<T>({
  listKey,
  columns,
  data,
  total,
  page,
  pageSize,
  search,
  onSearchChange,
  onPageChange,
  onPageSizeChange,
  loading = false,
  error = false,
  toolbar,
  emptyAction,
}: {
  listKey: string;
  columns: ColumnDef<T>[];
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  search: string;
  onSearchChange: (value: string) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  loading?: boolean;
  error?: boolean;
  toolbar?: React.ReactNode;
  emptyAction?: { label: string; onClick: () => void };
}) {
  const storageKey = `expertex:columns:${listKey}`;
  const defaults = useMemo(
    () =>
      Object.fromEntries(
        columns.map((column, index) => [column.id ?? String(index), true]),
      ),
    [columns],
  );
  const [visibility, setVisibility] = useState<VisibilityState>(defaults);
  const [settings, setSettings] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) setVisibility(JSON.parse(saved) as VisibilityState);
    } catch {}
  }, [storageKey]);
  const table = useReactTable({
    data,
    columns,
    state: { columnVisibility: visibility },
    onColumnVisibilityChange: setVisibility,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    rowCount: total,
  });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const start = total ? (page - 1) * pageSize + 1 : 0;
  const end = Math.min(page * pageSize, total);
  return (
    <section className="overflow-hidden rounded-lg border bg-card shadow-card">
      <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-80">
          <label htmlFor={`${listKey}-search`} className="sr-only">
            Buscar
          </label>
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id={`${listKey}-search`}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar código, nome ou descrição…"
            className="h-9 pl-9 pr-9"
          />
          {search && (
            <button
              aria-label="Limpar busca"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted"
              onClick={() => onSearchChange("")}
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
        {toolbar}
        <Button
          variant="outline"
          size="sm"
          className="ml-auto h-9 gap-2"
          onClick={() => setSettings(true)}
        >
          <Settings2 className="size-4" />
          Colunas
        </Button>
      </div>
      <nav
        aria-label="Paginação superior da listagem"
        className="flex items-center justify-between gap-3 border-b px-3 py-2 text-xs text-muted-foreground"
      >
        <span className="tabular">
          {start}–{end} de {total}
        </span>
        <PaginationControls
          page={page}
          pages={pages}
          loading={loading}
          onPageChange={onPageChange}
        />
      </nav>
      {loading ? (
        <LoadingState />
      ) : error ? (
        <DataState
          type="error"
          action={{
            label: "Tentar novamente",
            onClick: () => location.reload(),
          }}
        />
      ) : data.length === 0 ? (
        <DataState
          type={search ? "no-results" : "empty"}
          action={
            search
              ? { label: "Limpar busca", onClick: () => onSearchChange("") }
              : emptyAction
          }
        />
      ) : (
        <div className="max-h-[calc(100dvh-18rem)] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow>
                {table.getHeaderGroups()[0].headers.map((header) => (
                  <TableHead
                    key={header.id}
                    className="h-9 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider"
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} className="h-11 hover:bg-muted/50">
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id} className="px-2 py-1.5 text-xs">
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext(),
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <nav
        aria-label="Paginação da listagem"
        className="flex items-center justify-between border-t p-3"
      >
        <span className="text-xs text-muted-foreground">
          {start}–{end} de {total}
        </span>
        <PaginationControls
          page={page}
          pages={pages}
          loading={loading}
          onPageChange={onPageChange}
        />
      </nav>
      <ColumnSettingsDialog
        open={settings}
        onOpenChange={setSettings}
        table={table}
        pageSize={pageSize}
        onApply={(nextVisibility, nextSize) => {
          setVisibility(nextVisibility);
          localStorage.setItem(storageKey, JSON.stringify(nextVisibility));
          onPageSizeChange(nextSize);
        }}
        onRestore={() => {
          setVisibility(defaults);
          localStorage.removeItem(storageKey);
          onPageSizeChange(10);
        }}
      />
    </section>
  );
}

function PaginationControls({
  page,
  pages,
  loading,
  onPageChange,
}: {
  page: number;
  pages: number;
  loading: boolean;
  onPageChange: (page: number) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <Button
        variant="outline"
        size="icon"
        className="size-8"
        aria-label="Página anterior"
        disabled={page <= 1 || loading}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeft className="size-4" />
      </Button>
      <span className="min-w-20 text-center text-xs tabular">
        {page} de {pages}
      </span>
      <Button
        variant="outline"
        size="icon"
        className="size-8"
        aria-label="Próxima página"
        disabled={page >= pages || loading}
        onClick={() => onPageChange(page + 1)}
      >
        <ChevronRight className="size-4" />
      </Button>
    </div>
  );
}
