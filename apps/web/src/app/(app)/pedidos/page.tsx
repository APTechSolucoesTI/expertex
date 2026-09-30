"use client";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import Link from "next/link";
import { Eye, Plus, ScrollText } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { api, formatCurrency, formatDate, formatNumber } from "@/lib/api";
import type { ListResult, Order } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import { ConfigurableTable } from "@/components/configurable-table";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
export default function OrdersPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => setPage(1), [search, status, pageSize]);
  const query = useQuery({
    queryKey: ["orders", page, pageSize, search, status],
    queryFn: () =>
      api<ListResult<Order>>(
        `/orders?page=${page}&pageSize=${pageSize}&search=${encodeURIComponent(search)}${status ? `&status=${status}` : ""}`,
      ),
  });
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
        id: "billing",
        header: "Faturamento",
        cell: ({ row }) => (
          <StatusBadge
            status={
              row.original.billedQuantity <= 0
                ? "PENDING"
                : row.original.billedQuantity < row.original.totalQuantity
                  ? "PARTIAL"
                  : "BILLED"
            }
          />
        ),
      },
      {
        id: "value",
        header: "Valor",
        cell: ({ row }) => (
          <span className="block text-right font-medium tabular">
            {formatCurrency(row.original.totalValue)}
          </span>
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
        description="Pedidos, itens, prazos, produção e faturamento em uma visão operacional."
        icon={ScrollText}
        action={
          <Button asChild>
            <Link href="/pedidos/novo">
              <Plus className="size-4" />
              Nova ordem
            </Link>
          </Button>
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
          <select
            aria-label="Filtrar por status"
            className="h-9 rounded-md border bg-background px-3 text-xs"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">Todos os status</option>
            <option value="RELEASED">Liberado</option>
            <option value="IN_PRODUCTION">Em produção</option>
            <option value="OUTSOURCED">Terceirizado</option>
            <option value="COMPLETED">Concluído</option>
          </select>
        }
      />
    </>
  );
}
