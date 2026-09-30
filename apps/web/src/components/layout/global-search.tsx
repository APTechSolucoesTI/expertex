"use client";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Boxes,
  ClipboardList,
  Loader2,
  PackageSearch,
  UsersRound,
} from "lucide-react";
import { api } from "@/lib/api";
import type { ListResult, Order } from "@/lib/types";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
export function GlobalSearch({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["global-search", search],
    queryFn: () =>
      api<ListResult<Order>>(
        `/orders?search=${encodeURIComponent(search)}&pageSize=10`,
      ),
    enabled: open && search.trim().length >= 2,
  });
  const go = (url: string) => {
    onOpenChange(false);
    setSearch("");
    router.push(url);
  };
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput
        placeholder="Digite o número da OS, cliente ou produto…"
        value={search}
        onValueChange={setSearch}
      />
      <CommandList>
        <CommandEmpty>
          {query.isFetching ? (
            <span className="flex items-center gap-2">
              <Loader2 className="size-4 animate-spin" />
              Pesquisando…
            </span>
          ) : search.length < 2 ? (
            "Digite pelo menos 2 caracteres."
          ) : (
            "Nenhum resultado encontrado."
          )}
        </CommandEmpty>
        {query.data?.items.length ? (
          <CommandGroup heading="Ordens de produção">
            {query.data.items.map((order) => (
              <CommandItem
                key={order.id}
                value={`${order.number} ${order.customer.name}`}
                onSelect={() => go(`/pedidos/${order.id}`)}
              >
                <ClipboardList className="size-4" />
                <span className="font-mono text-xs">OS {order.number}</span>
                <span className="ml-2 truncate text-muted-foreground">
                  {order.customer.name}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}
        <CommandSeparator />
        <CommandGroup heading="Atalhos">
          <CommandItem onSelect={() => go("/clientes")}>
            <UsersRound />
            Clientes
          </CommandItem>
          <CommandItem onSelect={() => go("/produtos")}>
            <Boxes />
            Produtos
          </CommandItem>
          <CommandItem onSelect={() => go("/materiais")}>
            <PackageSearch />
            Materiais
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
