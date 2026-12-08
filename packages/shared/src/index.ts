import { z } from "zod";
import { sumOrderItemTotals } from "./order-pricing";
export {
  allocateOrderTotal,
  getItemTotal,
  getBilledValue,
  parseCurrencyInput,
  sumOrderItemTotals,
} from "./order-pricing";

export const operationalStatuses = [
  "WAITING",
  "RELEASED",
  "IN_PRODUCTION",
  "OUTSOURCED",
  "COMPLETED",
  "CANCELED",
] as const;
export type OperationalStatus = (typeof operationalStatuses)[number];
export const billingStatuses = ["PENDING", "PARTIAL", "BILLED"] as const;
export type BillingStatus = (typeof billingStatuses)[number];
export const productCategories = ["CURTAIN", "BLIND", "HARDWARE"] as const;
export type ProductCategory = (typeof productCategories)[number];
export const materialTypes = [
  "FABRIC",
  "RAIL",
  "ROD",
  "COMPONENT",
  "OTHER",
] as const;
export type MaterialType = (typeof materialTypes)[number];

export const permissionResources = [
  "dashboard",
  "pcp",
  "orders",
  "customers",
  "third_parties",
  "products",
  "materials",
  "reports",
  "imports",
  "users",
  "roles",
  "settings",
  "audit",
] as const;
export const permissionActions = [
  "view",
  "create",
  "edit",
  "archive",
  "change_production",
  "bill",
  "export",
  "admin",
] as const;
export type PermissionResource = (typeof permissionResources)[number];
export type PermissionAction = (typeof permissionActions)[number];
export type PermissionKey = `${PermissionResource}:${PermissionAction}`;

export const listQuerySchema = z.object({
  materialUsage: z.enum(["COMMON", "CURTAIN", "BLIND", "HARDWARE"]).optional(),
  productId: z.string().uuid().optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce
    .number()
    .int()
    .refine((value) => [10, 20, 30, 50, 100].includes(value))
    .default(10),
  search: z.string().trim().optional(),
  sortKey: z.string().trim().optional(),
  sortDirection: z.enum(["asc", "desc"]).default("asc"),
  status: z.string().trim().optional(),
  view: z
    .enum(["production", "third-parties", "canceled", "calendar"])
    .optional(),
  category: z.enum(productCategories).optional(),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
});
export type ListQuery = z.infer<typeof listQuerySchema>;
export type ListResult<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};

export const customerSchema = z.object({
  name: z.string().trim().min(2).max(160),
  tradeName: z.string().trim().max(160).optional().or(z.literal("")),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
  active: z.boolean().default(true),
});
export const thirdPartySchema = z.object({
  name: z.string().trim().min(2).max(160),
  legalName: z.string().trim().max(160).optional().or(z.literal("")),
  document: z.string().trim().max(30).optional().or(z.literal("")),
  contact: z.string().trim().max(160).optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  email: z.union([z.email(), z.literal("")]).optional(),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
  active: z.boolean().default(true),
});
export const productSchema = z.object({
  description: z.string().trim().min(2).max(240),
  category: z.enum(productCategories),
  unit: z.string().trim().min(1).max(20).default("UN"),
  defaultLeadDays: z.coerce.number().int().positive().optional(),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
  active: z.boolean().default(true),
});
export const materialSchema = z.object({
  usage: z.enum(["COMMON", "CURTAIN", "BLIND", "HARDWARE"]).default("COMMON"),
  code: z.string().trim().min(1).max(60),
  description: z.string().trim().min(2).max(240),
  type: z.enum(materialTypes),
  unit: z.string().trim().min(1).max(20),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
  active: z.boolean().default(true),
});
export const materialUpdateSchema = materialSchema
  .omit({ usage: true })
  .partial()
  .extend({ usage: z.enum(["COMMON", "CURTAIN", "BLIND", "HARDWARE"]).optional() });
export const orderSchema = z
  .object({
    number: z.string().trim().min(1).max(80),
    customerId: z.string().uuid(),
    releaseDate: z.coerce.date(),
    dueDate: z.coerce.date(),
    notes: z.string().trim().max(4000).optional().or(z.literal("")),
    totalValue: z
      .number({ error: "Informe um valor total válido." })
      .nonnegative("Informe um valor positivo ou zero.")
      .max(999999999999.99)
      .multipleOf(0.01, "Informe no máximo duas casas decimais.")
      .optional(),
    distributeTotal: z.boolean().default(false),
    items: z
      .array(
        z
          .object({
            clientId: z.string().uuid().optional(),
            parentClientId: z.string().uuid().nullable().optional(),
            productId: z.string().uuid(),
            quantity: z.coerce
              .number()
              .positive()
              .max(999999999.999)
              .multipleOf(0.001),
            unitValue: z.coerce.number().nonnegative().default(0),
            lineTotal: z
              .number({ error: "Informe um valor válido para o item." })
              .nonnegative("O valor do item não pode ser negativo.")
              .max(999999999999.99)
              .multipleOf(0.01, "Informe no máximo duas casas decimais.")
              .optional(),
            dueDate: z.preprocess(
              (value) => (value === "" ? undefined : value),
              z.coerce.date().optional(),
            ),
            outsourced: z.boolean().default(false),
            thirdPartyId: z.string().uuid().optional().or(z.literal("")),
            notes: z.string().trim().max(2000).optional().or(z.literal("")),
            materials: z
              .array(
                z.object({
                  materialId: z.string().uuid(),
                  quantity: z.coerce.number().positive(),
                  unit: z.string().min(1),
                }),
              )
              .default([]),
          })
          .refine((item) => !item.outsourced || Boolean(item.thirdPartyId), {
            path: ["thirdPartyId"],
            message: "Selecione o terceiro responsável.",
          }),
      )
      .min(1),
  })
  .superRefine((order, ctx) => {
    const clientIds = order.items.flatMap((item) =>
      item.clientId ? [item.clientId] : [],
    );
    if (new Set(clientIds).size !== clientIds.length)
      ctx.addIssue({
        code: "custom",
        path: ["items"],
        message: "Os itens precisam de identificadores diferentes.",
      });
    order.items.forEach((item, index) => {
      if (
        item.parentClientId &&
        (item.parentClientId === item.clientId ||
          !clientIds.includes(item.parentClientId))
      )
        ctx.addIssue({
          code: "custom",
          path: ["items", index, "parentClientId"],
          message: "Selecione um item desta OP para vincular a ferragem.",
        });
    });
    if (order.items.some((item) => item.lineTotal !== undefined)) {
      order.items.forEach((item, index) => {
        if (item.lineTotal === undefined)
          ctx.addIssue({
            code: "custom",
            path: ["items", index, "lineTotal"],
            message: "Informe o valor deste item.",
          });
      });
      if (order.items.every((item) => item.lineTotal !== undefined)) {
        try {
          const sum = sumOrderItemTotals(
            order.items.map((item) => item.lineTotal!),
          );
          if (order.totalValue !== undefined && sum !== order.totalValue)
            ctx.addIssue({
              code: "custom",
              path: ["totalValue"],
              message:
                "O total do pedido deve ser igual à soma dos valores dos itens.",
            });
        } catch (error) {
          ctx.addIssue({
            code: "custom",
            path: ["totalValue"],
            message:
              error instanceof Error
                ? error.message
                : "Revise os valores dos itens.",
          });
        }
      }
    }
    if (order.distributeTotal && order.totalValue === undefined)
      ctx.addIssue({
        code: "custom",
        path: ["totalValue"],
        message: "Informe o valor total para distribuir entre os itens.",
      });
    if (
      order.totalValue !== undefined &&
      order.items.some((item) => item.unitValue !== 0)
    )
      ctx.addIssue({
        code: "custom",
        path: ["totalValue"],
        message:
          "Informe o total do pedido ou os valores unitários dos itens, sem combinar os dois.",
      });
    const outsourced = order.items.filter((item) => item.outsourced);
    if (
      outsourced.length &&
      (outsourced.length !== order.items.length ||
        new Set(outsourced.map((item) => item.thirdPartyId)).size !== 1)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["items", 0, "thirdPartyId"],
        message:
          "A terceirização deve abranger a ordem inteira, com o mesmo terceiro.",
      });
    }
  });
// Edição operacional: não aceita valores, etapas ou exclusão de itens históricos.
export const orderEditSchema = z
  .object({
    number: z.string().trim().min(1).max(80),
    customerId: z.string().uuid(),
    releaseDate: z.iso.date(),
    dueDate: z.iso.date(),
    notes: z.string().trim().max(4000),
    expectedUpdatedAt: z.iso.datetime(),
    thirdPartyId: z.union([z.string().uuid(), z.literal("")]).optional(),
    items: z
      .array(
        z
          .object({
            id: z.string().uuid(),
            newHardware: z.boolean().optional(),
            parentItemId: z.string().uuid().nullable().optional(),
            productId: z.string().uuid(),
            quantity: z
              .number()
              .positive()
              .max(999999999.999)
              .multipleOf(0.001),
            dueDate: z.union([z.iso.date(), z.literal("")]),
            notes: z.string().trim().max(2000),
            materials: z
              .array(
                z
                  .object({
                    materialId: z.string().uuid(),
                    quantity: z
                      .number()
                      .positive()
                      .max(99999999999.999)
                      .multipleOf(0.001),
                    unit: z.string().trim().min(1).max(20),
                  })
                  .strict(),
              )
              .max(200)
              .refine(
                (materials) =>
                  new Set(materials.map((item) => item.materialId)).size ===
                  materials.length,
                { message: "Não repita o mesmo material no item." },
              ),
          })
          .strict(),
      )
      .min(1)
      .max(200)
      .refine(
        (items) => new Set(items.map((item) => item.id)).size === items.length,
        { message: "Não repita itens da ordem." },
      ),
  })
  .strict()
  .superRefine((order, ctx) => {
    if (order.dueDate < order.releaseDate)
      ctx.addIssue({
        code: "custom",
        path: ["dueDate"],
        message: "O prazo não pode ser anterior à liberação.",
      });
    order.items.forEach((item, index) => {
      if (item.dueDate && item.dueDate < order.releaseDate)
        ctx.addIssue({
          code: "custom",
          path: ["items", index, "dueDate"],
          message: "O prazo do item não pode ser anterior à liberação.",
        });
    });
  });
export type OrderEditInput = z.infer<typeof orderEditSchema>;

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});
export const statusLabels: Record<OperationalStatus, string> = {
  WAITING: "Aguardando",
  RELEASED: "Liberado",
  IN_PRODUCTION: "Em produção",
  OUTSOURCED: "Terceirizado",
  COMPLETED: "Finalizado",
  CANCELED: "Cancelado",
};

export const deadlineStatusLabels = {
  OVERDUE: "Atrasado",
  DUE_SOON: "Vencendo",
  ON_TIME: "No prazo",
  COMPLETED_EARLY: "Concluído antecipado",
  COMPLETED_ON_TIME: "Concluído no prazo",
  COMPLETED_LATE: "Concluído com atraso",
} as const;

export const billingStatusLabels: Record<BillingStatus, string> = {
  PENDING: "Pendente",
  PARTIAL: "Parcial",
  BILLED: "Faturado",
};

export const productCategoryLabels: Record<ProductCategory, string> = {
  CURTAIN: "Cortina",
  BLIND: "Persiana",
  HARDWARE: "Ferragem",
};

const domainLabels: Record<string, string> = {
  ...statusLabels,
  ...deadlineStatusLabels,
  ...billingStatusLabels,
  ...productCategoryLabels,
};

export function getDomainLabel(value?: string | null, fallback = "—") {
  if (!value) return fallback;
  const normalized = value.trim().toUpperCase().replaceAll("-", "_");
  return domainLabels[normalized] ?? value;
}

export function getProductionOriginLabel(outsourced: boolean) {
  return outsourced ? "Terceirizada" : "Produção própria";
}

export const productionLanes = [
  ["WAITING", "Aguardando"],
  ["RELEASED", "Liberado"],
  ["IN_PRODUCTION", "Em produção"],
  ["COMPLETED", "Finalizado"],
  ["BILLED", "Faturado"],
] as const;
export const outsourcingLanes = [
  ["CUTTING", "Enviado para Corte"],
  ["SENT", "Enviado para Terceiro"],
  ["RECEIVED", "Recebido Novamente"],
  ["BILLED", "Faturado"],
] as const;

export function productionStage(
  status: OperationalStatus,
  quantity: number,
  billedQuantity: number,
) {
  return status === "COMPLETED" && billedQuantity >= quantity
    ? "BILLED"
    : status;
}

export function orderProductionStage(
  items: Array<{
    status: OperationalStatus;
    quantity: number;
    billedQuantity: number;
  }>,
) {
  const active = items.filter((item) => item.status !== "CANCELED");
  if (!active.length) return "CANCELED" as const;
  const stages = active.map((item) =>
    productionStage(item.status, item.quantity, item.billedQuantity),
  );
  return (
    (
      [
        "WAITING",
        "RELEASED",
        "IN_PRODUCTION",
        "OUTSOURCED",
        "COMPLETED",
        "BILLED",
      ] as const
    ).find((stage) => stages.includes(stage)) ?? "WAITING"
  );
}

export function outsourcingStage(
  items: Array<{
    status: OperationalStatus;
    quantity: number;
    billedQuantity: number;
    outsourcing?: { stage?: string } | null;
  }>,
) {
  const active = items.filter((item) => item.status !== "CANCELED");
  if (
    active.length &&
    active.every((item) => item.billedQuantity >= item.quantity)
  )
    return "BILLED";
  if (active.length && active.every((item) => item.status === "COMPLETED"))
    return "RECEIVED";
  if (
    active.some(
      (item) =>
        item.status !== "COMPLETED" && item.outsourcing?.stage === "CUTTING",
    )
  )
    return "CUTTING";
  return "SENT";
}
