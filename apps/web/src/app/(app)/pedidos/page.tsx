"use client";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import Link from "next/link";
import { CalendarRange, Eye, FilterX, Plus, ScrollText } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { api, formatDate, formatNumber } from "@/lib/api";
import type { ListResult, Order, User } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import { ConfigurableTable } from "@/components/configurable-table";
import {
  MultiCombobox,
  type ComboboxOption,
} from "@/components/multi-combobox";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
export default function OrdersPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [statuses, setStatuses] = useState<string[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  useEffect(() => setPage(1), [search, statuses, from, to, pageSize]);
  const query = useQuery({
    queryKey: ["orders", page, pageSize, search, statuses, from, to],
    queryFn: () =>
      api<ListResult<Order>>(
        `/orders?page=${page}&pageSize=${pageSize}&search=${encodeURIComponent(search)}${statuses.length ? `&status=${statuses.join(",")}` : ""}${from ? `&from=${from}` : ""}${to ? `&to=${to}` : ""}`,
      ),
  });
  const userQuery = useQuery({
    queryKey: ["me"],
    queryFn: () => api<User>("/auth/me"),
  });
  const canCreate =
    userQuery.data?.permissions.includes("orders:create") ?? false;
  const columns = useMemo<ColumnDef<Order>[]>(
    () => [
      {
        id: "number",
        header: "OS",
        cell: ({ row }) => (
          <Link
            href={`/pedidos/${row.original.id}`}
            className="font-mono text-xs font-bold text-primary hover:underline"
          >
            #{row.original.number}
          </Link>
        ),
      },
      {
        id: "customer",
        header: "Cliente",
        cell: ({ row }) => (
          <span className="font-medium">{row.original.customer.name}</span>
        ),
      },
      {
        id: "product",
        header: "Produto",
        cell: ({ row }) => (
          <span
            className="block max-w-64 truncate"
            title={row.original.items
              .map((i) => i.product.description)
              .join(", ")}
          >
            {row.original.items[0]?.product.description}
            {row.original.items.length > 1
              ? ` +${row.original.items.length - 1}`
              : ""}
          </span>
        ),
      },
      {
        id: "quantity",
        header: "Quantidade",
        cell: ({ row }) => (
          <span className="block text-right tabular">
            {formatNumber(row.original.totalQuantity, 1)}
          </span>
        ),
      },
      {
        id: "dueDate",
        header: "Prazo",
        cell: ({ row }) => (
          <span className="whitespace-nowrap tabular">
            {formatDate(row.original.dueDate)}
          </span>
        ),
      },
      {
        id: "deadline",
        header: "Prazo atual",
        cell: ({ row }) => (
          <StatusBadge
            status={
              row.original.items.some((i) => i.deadlineStatus === "OVERDUE")
                ? "OVERDUE"
                : row.original.items.some(
                      (i) => i.deadlineStatus === "DUE_SOON",
                    )
                  ? "DUE_SOON"
                  : "ON_TIME"
            }
          />
        ),
      },
      {
        id: "status",
        header: "Produção",
        cell: ({ row }) => (
          <StatusBadge status={row.original.operationalStatus} />
        ),
      },
      {
        id: "actions",
        header: "Ações",
        enableHiding: false,
        cell: ({ row }) => (
          <div className="flex w-20 justify-end">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button asChild variant="ghost" size="icon" className="size-8">
                  <Link
                    href={`/pedidos/${row.original.id}`}
                    aria-label={`Visualizar OS ${row.original.number}`}
                  >
                    <Eye className="size-4" />
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Visualizar ordem</TooltipContent>
            </Tooltip>
          </div>
        ),
      },
    ],
    [],
  );
  return (
    <>
      <PageHeader
        title="Ordens de produção"
        description="Ambiente da produção para criar ordens, acompanhar prazos, materiais e andamento da fábrica."
        icon={ScrollText}
        action={
          canCreate ? (
            <Button asChild>
              <Link href="/pedidos/novo">
                <Plus className="size-4" />
                Nova ordem
              </Link>
            </Button>
          ) : null
        }
      />
      <ConfigurableTable
        listKey="orders"
        columns={columns}
        data={query.data?.items ?? []}
        total={query.data?.total ?? 0}
        page={page}
        pageSize={pageSize}
        search={search}
        onSearchChange={setSearch}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        loading={query.isLoading}
        error={query.isError}
        toolbar={
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <CalendarRange className="size-4 text-muted-foreground" />
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              Prazo ≥
              <Input
                aria-label="Prazo maior ou igual a"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                className="h-9 w-36 text-foreground"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              Prazo ≤
              <Input
                aria-label="Prazo menor ou igual a"
                type="date"
                value={to}
                min={from || undefined}
                onChange={(event) => setTo(event.target.value)}
                className="h-9 w-36 text-foreground"
              />
            </label>
            <MultiCombobox
              label="Status"
              options={orderStatusOptions}
              value={statuses}
              onChange={setStatuses}
              className="w-44"
            />
            {(from || to || statuses.length > 0) && (
              <Button
                variant="ghost"
                size="sm"
                className="h-9"
                onClick={() => {
                  setFrom("");
                  setTo("");
                  setStatuses([]);
                }}
              >
                <FilterX className="size-4" /> Limpar
              </Button>
            )}
          </div>
        }
      />
    </>
  );
}

const orderStatusOptions: ComboboxOption[] = [
  { value: "WAITING", label: "Aguardando" },
  { value: "RELEASED", label: "Liberado" },
  { value: "IN_PRODUCTION", label: "Em produção" },
  { value: "OUTSOURCED", label: "Terceirizado" },
  { value: "COMPLETED", label: "Concluído" },
  { value: "CANCELED", label: "Cancelado" },
];
