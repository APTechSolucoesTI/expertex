"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { ComboboxOption } from "@/components/multi-combobox";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type SelectPage<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};
export type SelectLoader<T> = (
  search: string,
  page: number,
  signal: AbortSignal,
) => Promise<SelectPage<T>>;
const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");

export function SearchableSelect<T extends ComboboxOption>({
  label,
  value,
  onValueChange,
  options = [],
  loadOptions,
  queryKey = label,
  initial,
  onSelectOption,
  placeholder = "Selecione…",
  searchPlaceholder,
  disabled = false,
  invalid = false,
  className,
  onBlur,
}: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options?: T[];
  loadOptions?: SelectLoader<T>;
  queryKey?: string;
  initial?: T | null;
  onSelectOption?: (option: T) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  onBlur?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selected, setSelected] = useState<T | null>(initial ?? null);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const query = useInfiniteQuery({
    queryKey: ["select-options", queryKey, debouncedSearch],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      loadOptions!(debouncedSearch, pageParam, signal),
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    enabled: open && !!loadOptions,
    retry: 1,
    staleTime: 30_000,
  });
  const waiting =
    !!loadOptions &&
    (search.trim() !== debouncedSearch ||
      (query.isFetching && !query.isFetchingNextPage));
  const results = loadOptions
    ? waiting
      ? []
      : (query.data?.pages.flatMap((page) => page.items) ?? [])
    : options.filter((option) =>
        normalize(`${option.label} ${option.description ?? ""}`).includes(
          normalize(search),
        ),
      );
  const current =
    options.find((option) => option.value === value) ??
    (selected?.value === value ? selected : null) ??
    (initial?.value === value ? initial : null) ??
    results.find((option) => option.value === value);
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) onBlur?.();
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          className={cn(
            "h-11 w-full min-w-0 justify-between bg-background font-normal text-foreground hover:text-foreground dark:hover:text-foreground sm:h-9",
            className,
          )}
          title={current?.label}
        >
          <span className={cn("truncate", !current && "text-muted-foreground")}>
            {current?.label ?? placeholder}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[min(420px,calc(100vw-2rem))] max-h-[var(--radix-popover-content-available-height)] overflow-hidden p-0"
      >
        <Command shouldFilter={false}>
          <CommandInput
            aria-label={`Pesquisar ${label.toLocaleLowerCase("pt-BR")}`}
            placeholder={
              searchPlaceholder ??
              `Pesquisar ${label.toLocaleLowerCase("pt-BR")}…`
            }
            value={search}
            onValueChange={setSearch}
          />
          <CommandList className="max-h-[min(300px,calc(var(--radix-popover-content-available-height)-6rem))]">
            {loadOptions && query.isError ? (
              <div role="alert" className="space-y-2 p-3 text-sm">
                <p>Não foi possível carregar as opções.</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void query.refetch()}
                >
                  Tentar novamente
                </Button>
              </div>
            ) : waiting || (loadOptions && query.isPending) ? (
              <div
                role="status"
                className="flex items-center gap-2 p-3 text-sm text-muted-foreground"
              >
                <Loader2 className="size-4 animate-spin" /> Buscando…
              </div>
            ) : (
              <>
                <CommandEmpty>Nenhuma opção encontrada.</CommandEmpty>
                {results.map((option) => (
                  <CommandItem
                    key={option.value}
                    value={option.value}
                    className="group min-h-11 sm:min-h-9"
                    onSelect={() => {
                      setSelected(option);
                      onValueChange(option.value);
                      onSelectOption?.(option);
                      setOpen(false);
                      onBlur?.();
                    }}
                  >
                    <Check
                      className={cn(
                        "size-4 shrink-0",
                        option.value === value ? "opacity-100" : "opacity-0",
                      )}
                    />
                    <span className="min-w-0 break-words">
                      <span className="block text-sm">{option.label}</span>
                      {option.description && (
                        <span className="block text-xs text-muted-foreground group-data-[selected=true]:text-accent-foreground">
                          {option.description}
                        </span>
                      )}
                    </span>
                  </CommandItem>
                ))}
              </>
            )}
          </CommandList>
          {loadOptions && query.hasNextPage && !waiting && !query.isError && (
            <div className="border-t p-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full"
                disabled={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
              >
                {query.isFetchingNextPage
                  ? "Carregando…"
                  : `Carregar mais (${results.length} de ${query.data?.pages[0].total})`}
              </Button>
            </div>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
