"use client";

import { Check, ChevronsUpDown, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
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

export type ComboboxOption = {
  value: string;
  label: string;
  description?: string;
};

export function MultiCombobox({
  label,
  searchPlaceholder,
  options,
  value,
  onChange,
  className,
  disabled = false,
}: {
  label: string;
  searchPlaceholder?: string;
  options: ComboboxOption[];
  value: string[];
  onChange: (value: string[]) => void;
  className?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.filter((option) => value.includes(option.value));
  const buttonLabel =
    selected.length === 0
      ? label
      : selected.length === 1
        ? selected[0].label
        : `${label}: ${selected.length}`;

  const toggle = (optionValue: string) => {
    onChange(
      value.includes(optionValue)
        ? value.filter((item) => item !== optionValue)
        : [...value, optionValue],
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            "h-9 min-w-40 max-w-64 justify-between gap-2 bg-background px-3 text-xs font-medium",
            value.length > 0 &&
              "border-primary/40 bg-secondary/60 text-secondary-foreground",
            className,
          )}
        >
          <span className="truncate">{buttonLabel}</span>
          <span className="flex shrink-0 items-center gap-1.5">
            {value.length > 0 && (
              <span className="grid min-w-5 place-items-center rounded bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                {value.length}
              </span>
            )}
            <ChevronsUpDown className="size-3.5 text-muted-foreground" />
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[min(360px,calc(100vw-2rem))] p-0"
      >
        <Command>
          <CommandInput
            aria-label={`Pesquisar ${label.toLocaleLowerCase("pt-BR")}`}
            placeholder={
              searchPlaceholder ?? `Buscar ${label.toLocaleLowerCase("pt-BR")}…`
            }
          />
          <CommandList>
            <CommandEmpty>Nenhuma opção encontrada.</CommandEmpty>
            <CommandGroup>
              {options.map((option) => {
                const checked = value.includes(option.value);
                return (
                  <CommandItem
                    key={option.value}
                    value={`${option.label} ${option.description ?? ""}`}
                    onSelect={() => toggle(option.value)}
                    className="min-h-10"
                  >
                    <span
                      className={cn(
                        "grid size-4 shrink-0 place-items-center rounded-sm border",
                        checked
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input",
                      )}
                    >
                      {checked && <Check className="size-3" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium">
                        {option.label}
                      </span>
                      {option.description && (
                        <span className="block truncate text-[10px] text-muted-foreground">
                          {option.description}
                        </span>
                      )}
                    </span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
          {value.length > 0 && (
            <div className="border-t p-2">
              <Button
                variant="ghost"
                size="sm"
                className="w-full"
                onClick={() => onChange([])}
              >
                <X className="size-3.5" /> Limpar seleção
              </Button>
            </div>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
