"use client";

import {
  SearchableSelect,
  type SelectLoader,
} from "@/components/searchable-select";
import type { ComboboxOption } from "@/components/multi-combobox";
import { api } from "@/lib/api";
import type { ListResult } from "@/lib/types";

type CatalogResource = "customers" | "products" | "materials";
type CatalogRecord = {
  id: string;
  code?: string;
  sku?: string;
  name?: string;
  tradeName?: string;
  description?: string;
  unit?: string;
};
export type CatalogOption = ComboboxOption & { unit?: string };
const labels: Record<CatalogResource, string> = {
  customers: "Cliente",
  products: "Produto",
  materials: "Material",
};

export function CatalogPicker({
  resource,
  value,
  onValueChange,
  onSelectOption,
  label = labels[resource],
  invalid,
  onBlur,
  initial,
  endpoint,
  productId,
  disabled,
}: {
  resource: CatalogResource;
  value: string;
  onValueChange: (value: string) => void;
  onSelectOption?: (option: CatalogOption) => void;
  label?: string;
  invalid?: boolean;
  onBlur?: () => void;
  initial?: CatalogOption | null;
  endpoint?: string;
  productId?: string;
  disabled?: boolean;
}) {
  const loadOptions: SelectLoader<CatalogOption> = async (
    search,
    page,
    signal,
  ) => {
    const params = new URLSearchParams({
      search,
      page: String(page),
      pageSize: "30",
    });
    if (resource === "materials" && productId)
      params.set("productId", productId);
    const result = await api<ListResult<CatalogRecord>>(
      `${endpoint ?? `/${resource}`}?${params}`,
      { signal },
    );
    return {
      ...result,
      items: result.items.map((item) => ({
        value: item.id,
        label: item.name ?? item.description ?? "",
        description: [item.code ?? item.sku, item.tradeName]
          .filter(Boolean)
          .join(" · "),
        unit: item.unit,
      })),
    };
  };
  return (
    <SearchableSelect
      label={label}
      queryKey={
        productId
          ? `${endpoint ?? resource}:${productId}`
          : (endpoint ?? resource)
      }
      disabled={disabled}
      value={value}
      onValueChange={onValueChange}
      loadOptions={loadOptions}
      onSelectOption={onSelectOption}
      invalid={invalid}
      onBlur={onBlur}
      initial={initial}
      searchPlaceholder={
        resource === "customers"
          ? "Nome, nome fantasia ou código…"
          : "Descrição ou código…"
      }
    />
  );
}
