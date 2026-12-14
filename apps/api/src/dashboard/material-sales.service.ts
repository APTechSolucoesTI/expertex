import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';

export const materialSalesQuerySchema = z
  .object({
    from: z.string().date().optional(),
    to: z.string().date().optional(),
    dateField: z.enum(['due', 'completion']).default('due'),
    materialId: z.string().uuid().optional(),
    categories: z
      .string()
      .regex(/^(CURTAIN|BLIND|HARDWARE)(,(CURTAIN|BLIND|HARDWARE))*$/)
      .optional(),
    customers: z.string().optional(),
    products: z.string().optional(),
    statuses: z
      .string()
      .regex(
        /^(WAITING|RELEASED|IN_PRODUCTION|OUTSOURCED|COMPLETED|CANCELED)(,(WAITING|RELEASED|IN_PRODUCTION|OUTSOURCED|COMPLETED|CANCELED))*$/,
      )
      .optional(),
    outsourced: z.enum(['true', 'false']).optional(),
    unit: z.string().trim().max(20).optional(),
    search: z.string().trim().max(240).default(''),
    page: z.coerce.number().int().min(1).max(1000000).default(1),
    pageSize: z.coerce
      .number()
      .int()
      .refine((value) => [10, 20, 30, 50, 100].includes(value))
      .default(10),
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    message: 'Informe um período válido.',
  })
  .refine(
    (value) =>
      [value.customers, value.products].every(
        (list) =>
          !list ||
          list
            .split(',')
            .every((id) => z.string().uuid().safeParse(id).success),
      ),
    { message: 'Selecione clientes e produtos válidos.' },
  );
export type MaterialSalesQuery = z.infer<typeof materialSalesQuerySchema>;

type MaterialRow = {
  materialId: string;
  code: string;
  material: string;
  unit: string;
  quantity: number;
  orders: number;
  products: number;
};
type SaleRow = {
  id: string;
  materialId: string;
  code: string;
  material: string;
  orderId: string;
  orderNumber: string;
  date: Date;
  dueDate: Date;
  completedAt: Date | null;
  customer: string;
  product: string;
  category: string;
  quantity: number;
  unit: string;
  registeredUnit: string;
};

@Injectable()
export class MaterialSalesService {
  constructor(private readonly prisma: PrismaService) {}

  private source(query: MaterialSalesQuery) {
    const today = new Date().toLocaleDateString('en-CA', {
      timeZone: 'America/Sao_Paulo',
    });
    const from = query.from ?? `${today.slice(0, 4)}-01-01`;
    const to = query.to ?? today;
    const conditions: Prisma.Sql[] = [
      Prisma.sql`o.archived_at IS NULL`,
      Prisma.sql`i.status <> 'CANCELED'`,
    ];
    if (query.dateField === 'completion')
      conditions.push(
        Prisma.sql`o.completed_at >= ${new Date(`${from}T00:00:00-03:00`)} AND o.completed_at <= ${new Date(`${to}T23:59:59.999-03:00`)}`,
      );
    else
      conditions.push(
        Prisma.sql`COALESCE(i.due_date, o.due_date) >= ${from}::date AND COALESCE(i.due_date, o.due_date) <= ${to}::date`,
      );
    if (query.materialId)
      conditions.push(Prisma.sql`m.id = ${query.materialId}::uuid`);
    if (query.categories)
      conditions.push(
        Prisma.sql`p.category::text IN (${Prisma.join(query.categories.split(','))})`,
      );
    if (query.customers)
      conditions.push(
        Prisma.sql`o.customer_id::text IN (${Prisma.join(query.customers.split(','))})`,
      );
    if (query.products)
      conditions.push(
        Prisma.sql`i.product_id::text IN (${Prisma.join(query.products.split(','))})`,
      );
    if (query.statuses)
      conditions.push(
        Prisma.sql`i.status::text IN (${Prisma.join(query.statuses.split(','))})`,
      );
    if (query.outsourced)
      conditions.push(
        Prisma.sql`i.outsourced = ${query.outsourced === 'true'}`,
      );
    // O vínculo mantém a unidade histórica da venda. Não convertemos unidades diferentes.
    return Prisma.sql`WITH source AS (
      SELECT i.id::text || ':' || m.id::text AS id, m.id AS "materialId", m.code,
        m.description AS material, o.id AS "orderId", o.number AS "orderNumber",
        o.release_date AS date, COALESCE(i.due_date,o.due_date) AS "dueDate", o.completed_at AS "completedAt",
        c.name AS customer, p.id AS "productId", p.description AS product, p.category::text AS category,
        l.quantity, COALESCE(NULLIF(trim(l.unit),''),m.unit) AS "registeredUnit",
        CASE WHEN upper(trim(COALESCE(NULLIF(trim(l.unit),''),m.unit))) IN ('M','METRO','METROS') THEN 'M'
          ELSE upper(trim(COALESCE(NULLIF(trim(l.unit),''),m.unit))) END AS unit
      FROM order_item_materials l JOIN order_items i ON i.id=l.order_item_id
      JOIN orders o ON o.id=i.order_id JOIN products p ON p.id=i.product_id
      JOIN materials m ON m.id=l.material_id JOIN customers c ON c.id=o.customer_id
      WHERE ${Prisma.join(conditions, ' AND ')}
    )`;
  }

  private grouped() {
    return Prisma.sql`, grouped AS (
      SELECT "materialId",code,material,unit,round(sum(quantity),3)::float8 AS quantity,
        count(DISTINCT "orderId")::int AS orders, count(DISTINCT "productId")::int AS products
      FROM source GROUP BY "materialId",code,material,unit
    )`;
  }

  async overview(query: MaterialSalesQuery) {
    const search = `%${query.search.replace(/[\\%_]/g, '\\$&')}%`;
    const source = this.source(query);
    const grouped = this.grouped();
    const match = Prisma.sql`(code ILIKE ${search} OR material ILIKE ${search})`;
    const offset = (query.page - 1) * query.pageSize;
    return this.prisma.$transaction(
      async (tx) => {
        const units = await tx.$queryRaw<
          Array<{
            unit: string;
            quantity: number;
            materials: number;
            orders: number;
          }>
        >(Prisma.sql`${source}
        SELECT unit,round(sum(quantity),3)::float8 AS quantity,count(DISTINCT "materialId")::int AS materials,
          count(DISTINCT "orderId")::int AS orders FROM source WHERE ${match} GROUP BY unit ORDER BY unit`);
        const rankingUnit = units.some((row) => row.unit === query.unit)
          ? query.unit!
          : units.some((row) => row.unit === 'M')
            ? 'M'
            : (units[0]?.unit ?? 'M');
        const [summary] = await tx.$queryRaw<
          Array<{ materials: number; orders: number; lines: number }>
        >(Prisma.sql`${source}
        SELECT count(DISTINCT "materialId")::int AS materials,count(DISTINCT "orderId")::int AS orders,count(*)::int AS lines FROM source WHERE ${match}`);
        const [count] = await tx.$queryRaw<Array<{ total: number }>>(
          Prisma.sql`${source}${grouped} SELECT count(*)::int AS total FROM grouped WHERE ${match}`,
        );
        const items = await tx.$queryRaw<MaterialRow[]>(
          Prisma.sql`${source}${grouped} SELECT * FROM grouped WHERE ${match} ORDER BY unit,quantity DESC,material,"materialId" LIMIT ${query.pageSize} OFFSET ${offset}`,
        );
        const top = await tx.$queryRaw<MaterialRow[]>(
          Prisma.sql`${source}${grouped} SELECT * FROM grouped WHERE ${match} AND unit=${rankingUnit} ORDER BY quantity DESC,material,"materialId" LIMIT 10`,
        );
        return {
          items,
          total: count.total,
          page: query.page,
          pageSize: query.pageSize,
          summary,
          units,
          top,
          rankingUnit,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async sales(query: MaterialSalesQuery) {
    const search = `%${query.search.replace(/[\\%_]/g, '\\$&')}%`;
    const match = Prisma.sql`(${query.unit ? Prisma.sql`unit=${query.unit}` : Prisma.sql`true`}) AND
      ("orderNumber" ILIKE ${search} OR customer ILIKE ${search} OR product ILIKE ${search} OR material ILIKE ${search} OR code ILIKE ${search})`;
    const source = this.source(query);
    return this.prisma.$transaction(
      async (tx) => {
        const [count] = await tx.$queryRaw<
          Array<{ total: number; orders: number }>
        >(
          Prisma.sql`${source} SELECT count(*)::int AS total,count(DISTINCT "orderId")::int AS orders FROM source WHERE ${match}`,
        );
        const units = await tx.$queryRaw<
          Array<{ unit: string; quantity: number }>
        >(
          Prisma.sql`${source} SELECT unit,round(sum(quantity),3)::float8 AS quantity FROM source WHERE ${match} GROUP BY unit ORDER BY unit`,
        );
        const items = await tx.$queryRaw<SaleRow[]>(
          Prisma.sql`${source} SELECT id,"materialId",code,material,"orderId","orderNumber",date,"dueDate","completedAt",customer,product,category,quantity::float8 AS quantity,unit,"registeredUnit" FROM source WHERE ${match} ORDER BY date DESC,"orderNumber","orderId",id LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}`,
        );
        return {
          items,
          total: count.total,
          orders: count.orders,
          units,
          page: query.page,
          pageSize: query.pageSize,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async options(query: MaterialSalesQuery) {
    const where: Prisma.MaterialWhereInput = {
      OR: [
        { code: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
      ],
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.material.findMany({
        where,
        select: { id: true, code: true, description: true, unit: true },
        orderBy: [{ description: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.material.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }
}
