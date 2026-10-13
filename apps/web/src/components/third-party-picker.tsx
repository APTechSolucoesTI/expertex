"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { api } from "@/lib/api";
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

type ThirdPartyOption = { id: string; code: string; name: string };

export function ThirdPartyPicker({
  value,
  onChange,
  initial,
}: {
  value: string;
  onChange: (value: string) => void;
  initial?: ThirdPartyOption | null;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<ThirdPartyOption | null>(
    initial ?? null,
  );
  const deferredSearch = useDeferredValue(search);
  const options = useQuery({
    queryKey: ["third-party-options", deferredSearch],
    queryFn: () =>
      api<ThirdPartyOption[]>(
        `/third-parties/options?search=${encodeURIComponent(deferredSearch)}`,
      ),
    enabled: open,
  });
  const current =
    selected?.id === value
      ? selected
      : (options.data?.find((party) => party.id === value) ??
        (initial?.id === value ? initial : null));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-label="Terceiro responsável"
          aria-expanded={open}
          className="w-full justify-between font-normal"
        >
          {current ? `${current.code} · ${current.name}` : "Buscar terceiro..."}
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(90vw,420px)] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Nome ou código do terceiro..."
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            <CommandEmpty>
              {options.isLoading
                ? "Buscando..."
                : "Nenhum terceiro ativo encontrado."}
            </CommandEmpty>
            {options.data?.map((party) => (
              <CommandItem
                key={party.id}
                value={party.id}
                onSelect={() => {
                  setSelected(party);
                  onChange(party.id);
                  setOpen(false);
                }}
              >
                <Check
                  className={`mr-2 size-4 ${value === party.id ? "opacity-100" : "opacity-0"}`}
                />
                {party.code} · {party.name}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
