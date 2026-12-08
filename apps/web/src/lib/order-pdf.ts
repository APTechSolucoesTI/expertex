import { getDomainLabel, getProductionOriginLabel } from "@expertex/shared";
import { formatCurrency, formatDate, formatNumber } from "@/lib/api";
import type { Order } from "@/lib/types";
import { getItemTotal } from "@expertex/shared";
import { createExpertexPdf } from "@/lib/pdf-report";
import { formatOrderQuantity } from "@/lib/order-quantity";

type OrderPdfOptions = {
  includeFinancial: boolean;
};

const formatDateTime = (value: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));

export async function generateOrderPdf(order: Order, options: OrderPdfOptions) {
  const report = await createExpertexPdf({
    title: "Ordem de produção",
    subtitle: order.customer.name,
    reference: `OP-${order.number}`,
  });

  report.section("Identificação e planejamento");
  report.infoGrid([
    {
      label: "Cliente",
      value: `${order.customer.code} · ${order.customer.name}`,
    },
    { label: "Liberação", value: formatDate(order.releaseDate) },
    { label: "Prazo", value: formatDate(order.dueDate) },
    { label: "Situação", value: getDomainLabel(order.operationalStatus) },
    {
      label: "Responsabilidade",
      value: getProductionOriginLabel(
        order.items.some((item) => item.outsourced),
      ),
    },
    { label: "Origem", value: order.source || "Cadastro no sistema" },
  ]);

  report.section(
    "Itens da ordem",
    `${order.items.length} item(ns) · ${formatOrderQuantity(order)}`,
  );
  report.table(
    [
      { label: "SKU", width: 22 },
      { label: "Descrição", width: 58 },
      { label: "Qtd.", width: 17, align: "right" },
      { label: "Prazo", width: 23, align: "center" },
      { label: "Status", width: 27 },
      { label: "Execução", width: 25 },
    ],
    order.items.map((item) => [
      item.product.sku,
      `${item.product.description}${item.parentItemId ? ` · vinculado a ${order.items.find((parent) => parent.id === item.parentItemId)?.product.description ?? "cortina/persiana"}` : ""}`,
      `${formatNumber(item.quantity, 3)} ${item.unit ?? item.product.unit ?? "UN"}`,
      formatDate(item.dueDate || order.dueDate),
      getDomainLabel(item.status),
      item.outsourcing?.thirdParty
        ? `${item.outsourcing.thirdParty.code} · ${item.outsourcing.thirdParty.name}`
        : item.outsourcing?.supplier ||
          getProductionOriginLabel(item.outsourced),
    ]),
  );

  if (options.includeFinancial) {
    report.section("Resumo financeiro");
    report.infoGrid([
      { label: "Valor total", value: formatCurrency(order.totalValue ?? 0) },
      {
        label: "Quantidade faturada",
        value: formatNumber(order.billedQuantity ?? 0, 2),
      },
      {
        label: "Situação do faturamento",
        value: getDomainLabel(
          (order.billedQuantity ?? 0) <= 0
            ? "PENDING"
            : (order.billedQuantity ?? 0) < order.totalQuantity
              ? "PARTIAL"
              : "BILLED",
        ),
      },
    ]);
    report.table(
      [
        { label: "SKU", width: 27 },
        { label: "Item", width: 76 },
        { label: "Valor unitário", width: 34, align: "right" },
        { label: "Valor total", width: 37, align: "right" },
      ],
      order.items.map((item) => [
        item.product.sku,
        item.product.description,
        order.pricingMode === "ORDER_TOTAL"
          ? "Sem distribuição"
          : formatCurrency(item.unitValue ?? 0),
        order.pricingMode === "ORDER_TOTAL"
          ? "—"
          : formatCurrency(getItemTotal(item)),
      ]),
    );
  }

  const materials = order.items.flatMap((item) =>
    item.materials.map((link) => [
      link.material.code,
      link.material.description,
      item.product.description,
      `${formatNumber(link.quantity, 3)} ${link.unit}`,
    ]),
  );
  if (materials.length) {
    report.section("Materiais vinculados");
    report.table(
      [
        { label: "Código", width: 24 },
        { label: "Material", width: 55 },
        { label: "Aplicado em", width: 55 },
        { label: "Quantidade", width: 28, align: "right" },
      ],
      materials,
    );
  }

  const history = order.items
    .flatMap((item) =>
      (item.events ?? []).map((event) => ({
        ...event,
        product: item.product.description,
      })),
    )
    .sort(
      (left, right) =>
        new Date(left.occurredAt).getTime() -
        new Date(right.occurredAt).getTime(),
    );
  report.section("Histórico da ordem", "Eventos em ordem cronológica.");
  report.table(
    [
      { label: "Data e hora", width: 28 },
      { label: "Item", width: 55 },
      { label: "Alteração", width: 40 },
      { label: "Responsável", width: 34 },
      { label: "Observação", width: 45 },
    ],
    history.map((event) => [
      formatDateTime(event.occurredAt),
      event.product,
      event.previousStatus
        ? `${getDomainLabel(event.previousStatus)} > ${getDomainLabel(event.newStatus)}`
        : getDomainLabel(event.newStatus),
      event.user?.name || "Sistema",
      event.note,
    ]),
  );

  report.note("Observações da ordem", order.notes);
  report.note(
    "Validação e responsabilidade",
    "Documento emitido pelo Expertex a partir do histórico persistido da ordem de produção. Os eventos e responsáveis acima correspondem aos registros disponíveis no momento da geração.",
  );
  report.save(`expertex-op-${order.number}.pdf`);
}
