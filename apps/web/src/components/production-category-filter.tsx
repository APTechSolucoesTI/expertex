"use client";
import { SearchableSelect } from "@/components/searchable-select";

export function ProductionCategoryFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <span className="text-sm font-semibold">Visão do PCP</span>
      <SearchableSelect
        label="Categoria da operação"
        value={value}
        onValueChange={onChange}
        className="w-full sm:w-52"
        options={[
          { value: "ALL", label: "Todos" },
          { value: "CURTAIN", label: "Cortinas" },
          { value: "BLIND", label: "Persianas" },
          { value: "HARDWARE", label: "Ferragens" },
        ]}
        searchPlaceholder="Pesquisar operação…"
      />
      <span className="text-xs text-muted-foreground">
        Categoria dos produtos da OP
      </span>
    </div>
  );
}
