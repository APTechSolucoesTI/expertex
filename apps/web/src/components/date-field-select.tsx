"use client";

import { SearchableSelect } from "@/components/searchable-select";

export function DateFieldSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: "due" | "completion") => void;
}) {
  return (
    <div className="space-y-1">
      <span className="block text-xs font-medium">Período por</span>
      <SearchableSelect
        label="Período por"
        value={value}
        onValueChange={(value) => onChange(value as "due" | "completion")}
        options={[
          { value: "due", label: "Prazo de entrega" },
          { value: "completion", label: "Data de finalização" },
        ]}
        className="w-full sm:w-48"
      />
    </div>
  );
}
