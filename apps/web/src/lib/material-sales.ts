import type { ListResult } from "@/lib/types";
import { api, formatNumber } from "@/lib/api";
import { createExpertexPdf } from "@/lib/pdf-report";

export type MaterialTotal = {
  materialId: string;
  code: string;
  material: string;
  unit: string;
  quantity: number;
  orders: number;
  products: number;
};
export type MaterialUnitTotal = {
  unit: string;
  quantity: number;
  materials?: number;
  orders?: number;
};
export type MaterialOverview = ListResult<MaterialTotal> & {
  summary: { materials: number; orders: number; lines: number };
  units: MaterialUnitTotal[];
  top: MaterialTotal[];
  rankingUnit: string;
};
export type MaterialSale = {
  id: string;
  materialId: string;
  code: string;
  material: string;
  orderId: string;
  orderNumber: string;
  date: string;
  dueDate: string;
  completedAt: string | null;
  customer: string;
  product: string;
  category: string;
  quantity: number;
  unit: string;
  registeredUnit: string;
};
export type MaterialSaleReport = ListResult<MaterialSale> & {
  units: MaterialUnitTotal[];
  orders: number;
};
export const materialUnitLabel = (unit: string) => (unit === "M" ? "m" : unit);

export async function allMaterialRows<T>(
  endpoint: string,
  params: URLSearchParams,
) {
  const query = new URLSearchParams(params);
  query.set("pageSize", "100");
  const items: T[] = [];
  let expectedTotal: number | undefined;
  for (let page = 1; ; page++) {
    query.set("page", String(page));
    const result = await api<ListResult<T>>(`${endpoint}?${query}`);
    expectedTotal ??= result.total;
    if (result.total !== expectedTotal)
      throw new Error(
        "Os dados foram atualizados durante a exportação. Tente novamente.",
      );
    items.push(...result.items);
    if (items.length >= result.total) return items;
    if (!result.items.length)
      throw new Error("A exportação ficou incompleta. Tente novamente.");
  }
}

export async function exportMaterialRows(
  type: "xlsx" | "pdf",
  title: string,
  subtitle: string,
  columns: Array<{
    label: string;
    width: number;
    align?: "left" | "right" | "center";
  }>,
  rows: Array<Array<string | number>>,
) {
  if (!rows.length)
    throw new Error("Nenhum registro para exportar com estes filtros.");
  const filename = `expertex-materiais-${new Date().toISOString().slice(0, 10)}`;
  if (type === "xlsx") {
    const XLSX = await import("xlsx");
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      columns.map((column) => column.label),
      ...rows,
    ]);
    sheet["!cols"] = columns.map((column) => ({
      wch: Math.min(54, Math.max(12, column.width)),
    }));
    sheet["!autofilter"] = {
      ref: XLSX.utils.encode_range({
        s: { r: 0, c: 0 },
        e: { r: rows.length, c: columns.length - 1 },
      }),
    };
    XLSX.utils.book_append_sheet(workbook, sheet, "Materiais");
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([
        [title],
        [subtitle],
        [
          "Base",
          "Quantidades de materiais registradas nos itens das OPs. Exclui cancelados e arquivados.",
        ],
      ]),
      "Filtros",
    );
    XLSX.writeFile(workbook, `${filename}.xlsx`);
  } else {
    const report = await createExpertexPdf({
      title,
      subtitle,
      reference: "MATERIAIS",
      orientation: "landscape",
    });
    report.section(
      "Materiais das vendas",
      "Quantidades registradas nos itens das OPs. Exclui cancelados e arquivados.",
    );
    report.table(
      columns,
      rows.map((row) =>
        row.map((cell) =>
          typeof cell === "number" ? formatNumber(cell, 3) : cell,
        ),
      ),
    );
    report.save(`${filename}.pdf`);
  }
}
