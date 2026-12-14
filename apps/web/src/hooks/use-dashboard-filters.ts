"use client";

import { useEffect, useState } from "react";

export type DashboardFilterState = {
  dateRange: { from: string; to: string; preset: string };
  dateField: "due" | "completion";
  categories: string[];
  statuses: string[];
  origins: string[];
  customers: string[];
  products: string[];
  materialId: string;
  materialLabel: string;
  materialSearch: string;
  materialUnit: string;
  tab: string;
};
const storageKey = "expertex:dashboard:filters";

function readFilters(
  query: string,
  defaults: DashboardFilterState,
): DashboardFilterState {
  const params = new URLSearchParams(query);
  const values = (key: string) =>
    params.get(key)?.split(",").filter(Boolean) ?? [];
  const date = (key: string, fallback: string) => {
    const value = params.get(key) ?? "";
    return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(Date.parse(`${value}T12:00:00`))
      ? value
      : fallback;
  };
  return {
    dateRange: {
      from: date("from", defaults.dateRange.from),
      to: date("to", defaults.dateRange.to),
      preset: params.get("preset") ?? "custom",
    },
    dateField: params.get("dateField") === "completion" ? "completion" : "due",
    categories: values("categories"),
    statuses: values("statuses"),
    origins: values("outsourced"),
    customers: values("customers"),
    products: values("products"),
    materialId: params.get("materialId") ?? "",
    materialLabel: params.get("materialLabel") ?? "",
    materialSearch: params.get("materialSearch") ?? "",
    materialUnit: params.get("materialUnit") ?? "",
    tab: ["executive", "delays", "mix", "materials"].includes(
      params.get("tab") ?? "",
    )
      ? params.get("tab")!
      : defaults.tab,
  };
}

export function dashboardFilterQuery(filters: DashboardFilterState) {
  const params = new URLSearchParams({
    ...filters.dateRange,
    dateField: filters.dateField,
    tab: filters.tab,
  });
  for (const key of [
    "categories",
    "statuses",
    "customers",
    "products",
  ] as const) {
    if (filters[key].length) params.set(key, filters[key].join(","));
  }
  if (filters.origins.length === 1)
    params.set("outsourced", filters.origins[0]);
  for (const key of [
    "materialId",
    "materialLabel",
    "materialSearch",
    "materialUnit",
  ] as const) {
    if (filters[key]) params.set(key, filters[key]);
  }
  return params.toString();
}

export function useDashboardFilters(defaults: DashboardFilterState) {
  const [filters, setFilters] = useState(defaults);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const restore = () => {
      if (window.location.pathname !== "/dashboard") return;
      let query = window.location.search;
      if (!new URLSearchParams(query).has("from")) {
        try {
          query = sessionStorage.getItem(storageKey) ?? "";
        } catch {
          /* Preferências podem estar indisponíveis no navegador. */
        }
      }
      setFilters(query ? readFilters(query, defaults) : defaults);
    };
    restore();
    setReady(true);
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [defaults]);
  useEffect(() => {
    if (!ready || window.location.pathname !== "/dashboard") return;
    const query = dashboardFilterQuery(filters);
    try {
      sessionStorage.setItem(storageKey, query);
    } catch {
      /* A URL continua preservando os filtros. */
    }
    const url = `/dashboard?${query}`;
    if (`${window.location.pathname}${window.location.search}` !== url)
      window.history.replaceState(window.history.state, "", url);
  }, [filters, ready]);
  return { filters, setFilters, ready };
}
