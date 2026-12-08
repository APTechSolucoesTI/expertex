import type { QueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { ListResult, Order } from "@/lib/types";

export function invalidateOrderViews(client: QueryClient) {
  return client.invalidateQueries({
    predicate: ({ queryKey }) =>
      typeof queryKey[0] === "string" &&
      /^(order|orders|pcp|dashboard|reports)/.test(queryKey[0]),
  });
}

export async function fetchCalendarOrders(params: URLSearchParams) {
  const query = new URLSearchParams(params);
  query.set("view", "calendar");
  query.set("pageSize", "100");
  const items: Order[] = [];
  let total = 0;
  for (let page = 1; ; page++) {
    query.set("page", String(page));
    const result = await api<ListResult<Order>>(`/orders?${query}`);
    items.push(...result.items);
    total = result.total;
    if (items.length >= total || !result.items.length) break;
  }
  return { items, total };
}
