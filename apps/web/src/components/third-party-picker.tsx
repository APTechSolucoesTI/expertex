"use client";

import {
  SearchableSelect,
  type SelectLoader,
} from "@/components/searchable-select";
import { api } from "@/lib/api";
import type { ListResult } from "@/lib/types";

type ThirdPartyOption = { id: string; code: string; name: string };
type SelectOption = { value: string; label: string; description: string };
const option = (party: ThirdPartyOption): SelectOption => ({
  value: party.id,
  label: party.name,
  description: party.code,
});
const loadOptions: SelectLoader<SelectOption> = async (
  search,
  page,
  signal,
) => {
  const params = new URLSearchParams({ search, page: String(page) });
  const result = await api<ListResult<ThirdPartyOption>>(
    `/third-parties/options?${params}`,
    { signal },
  );
  return { ...result, items: result.items.map(option) };
};

export function ThirdPartyPicker({
  value,
  onChange,
  initial,
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  initial?: ThirdPartyOption | null;
  disabled?: boolean;
}) {
  return (
    <SearchableSelect
      label="Terceiro responsável"
      queryKey="third-party-options"
      value={value}
      disabled={disabled}
      onValueChange={onChange}
      loadOptions={loadOptions}
      initial={initial ? option(initial) : null}
      placeholder="Buscar terceiro…"
      searchPlaceholder="Nome ou código do terceiro…"
    />
  );
}
