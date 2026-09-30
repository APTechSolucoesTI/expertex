import { Injectable } from '@nestjs/common';
import { OperationalStatus, Prisma, ProductCategory } from '@prisma/client';
import { getDomainLabel, getProductionOriginLabel } from '@expertex/shared';
import { PrismaService } from '../prisma/prisma.service';
import {
  billingStatus,
  businessDaysBetween,
  deadlineStatus,
} from '../common/business-rules';

export type DashboardFilters = {
  from?: string;
  to?: string;
  customerId?: string;
  productId?: string;
  customers?: string;
  products?: string;
  category?: ProductCategory;
  categories?: string;
  status?: string;
  statuses?: string;
  outsourced?: string;
  search?: string;
  month?: string;
  page?: string;
  pageSize?: string;
};

const dashboardItemInclude = {
  order: { include: { customer: true } },
  product: true,
  materials: { include: { material: true } },
} satisfies Prisma.OrderItemInclude;

type DashboardItem = Prisma.OrderItemGetPayload<{
  include: typeof dashboardItemInclude;
}>;

const finite = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};
@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async filterOptions() {
    const [customers, products] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where: { active: true },
        select: { id: true, name: true, tradeName: true, code: true },
        orderBy: { name: 'asc' },
        take: 1000,
      }),
      this.prisma.product.findMany({
        where: { active: true },
        select: { id: true, sku: true, description: true, category: true },
        orderBy: { description: 'asc' },
        take: 1000,
      }),
    ]);
    return { customers, products };
  }

  async overview(filters: DashboardFilters) {
    const { from, to } = this.range(filters);
    const items = await this.findItems(filters, from, to);
    const rows = items.map((item) => this.decorateItem(item));
    const now = new Date();
    const orderIds = new Set(rows.map((row) => row.orderId));
    const completed = rows.filter((row) => row.status === 'COMPLETED');
    const onTime = completed.filter((row) => !row.isLate);
    const overdue = rows.filter((row) => row.isOverdue);
    const dueSoon = rows.filter((row) => row.deadlineStatus === 'DUE_SOON');
    const active = rows.filter(
      (row) => !['COMPLETED', 'CANCELED'].includes(row.status),
    );

    const monthly = new Map<
      string,
      {
        scheduled: number;
        delivered: number;
        billed: number;
        pending: number;
        overdue: number;
        onTime: number;
        late: number;
        orders: Set<string>;
        productionValue: number;
        billedValue: number;
      }
    >();
    for (const month of this.monthsBetween(from, to)) {
      monthly.set(month, {
        scheduled: 0,
        delivered: 0,
        billed: 0,
        pending: 0,
        overdue: 0,
        onTime: 0,
        late: 0,
        orders: new Set<string>(),
        productionValue: 0,
        billedValue: 0,
      });
    }

    const byStatus = new Map<string, number>();
    const byCategory = new Map<string, number>();
    const products = new Map<
      string,
      {
        id: string;
        label: string;
        quantity: number;
        value: number;
        delayedQuantity: number;
        delayedItems: number;
        delayDays: number;
      }
    >();
    const customers = new Map<
      string,
      {
        id: string;
        label: string;
        quantity: number;
        value: number;
        orders: Set<string>;
        delayedItems: number;
        delayDays: number;
      }
    >();
    const materials = new Map<
      string,
      { label: string; quantity: number; orders: Set<string> }
    >();

    for (const row of rows) {
      const bucket = monthly.get(row.month);
      if (bucket) {
        bucket.scheduled += row.quantity;
        bucket.delivered += row.status === 'COMPLETED' ? row.quantity : 0;
        bucket.billed += row.billedQuantity;
        bucket.pending += ['COMPLETED', 'CANCELED'].includes(row.status)
          ? 0
          : row.quantity;
        bucket.overdue += row.isOverdue ? row.quantity : 0;
        bucket.onTime +=
          row.status === 'COMPLETED' && !row.isLate ? row.quantity : 0;
        bucket.late += row.isLate ? row.quantity : 0;
        bucket.orders.add(row.orderId);
        bucket.productionValue += row.totalValue;
        bucket.billedValue += row.billedValue;
      }

      byStatus.set(row.status, (byStatus.get(row.status) ?? 0) + row.quantity);
      byCategory.set(
        row.category,
        (byCategory.get(row.category) ?? 0) + row.quantity,
      );

      const product = products.get(row.productId) ?? {
        id: row.productId,
        label: row.product,
        quantity: 0,
        value: 0,
        delayedQuantity: 0,
        delayedItems: 0,
        delayDays: 0,
      };
      product.quantity += row.quantity;
      product.value += row.totalValue;
      if (row.isLate) {
        product.delayedQuantity += row.quantity;
        product.delayedItems += 1;
        product.delayDays += row.delayDays;
      }
      products.set(row.productId, product);

      const customer = customers.get(row.customerId) ?? {
        id: row.customerId,
        label: row.customer,
        quantity: 0,
        value: 0,
        orders: new Set<string>(),
        delayedItems: 0,
        delayDays: 0,
      };
      customer.quantity += row.quantity;
      customer.value += row.totalValue;
      customer.orders.add(row.orderId);
      if (row.isLate) {
        customer.delayedItems += 1;
        customer.delayDays += row.delayDays;
      }
      customers.set(row.customerId, customer);
    }

    for (const item of items) {
      for (const link of item.materials) {
        const material = materials.get(link.materialId) ?? {
          label: `${link.material.code} — ${link.material.description}`,
          quantity: 0,
          orders: new Set<string>(),
        };
        material.quantity += finite(link.quantity);
        material.orders.add(item.orderId);
        materials.set(link.materialId, material);
      }
    }

    const productionValue = rows.reduce((sum, row) => sum + row.totalValue, 0);
    const billedValue = rows.reduce((sum, row) => sum + row.billedValue, 0);
    const quantity = rows.reduce((sum, row) => sum + row.quantity, 0);
    const billedQuantity = rows.reduce(
      (sum, row) => sum + row.billedQuantity,
      0,
    );
    const delayPopulation = completed.length + overdue.length;
    const latePopulation = rows.filter((row) => row.isLate).length;
    const averageDelayDays = latePopulation
      ? rows.reduce((sum, row) => sum + (row.isLate ? row.delayDays : 0), 0) /
        latePopulation
      : 0;

    const capacities = await this.prisma.productionCapacity.findMany({
      where: { date: { gte: from, lte: to } },
      orderBy: { date: 'asc' },
    });

    const aging = [
      { label: '1–7 dias', min: 1, max: 7 },
      { label: '8–15 dias', min: 8, max: 15 },
      { label: '16–30 dias', min: 16, max: 30 },
      { label: '31+ dias', min: 31, max: Number.POSITIVE_INFINITY },
    ].map((range) => {
      const entries = overdue.filter(
        (row) => row.delayDays >= range.min && row.delayDays <= range.max,
      );
      return {
        label: range.label,
        items: entries.length,
        quantity: entries.reduce((sum, row) => sum + row.quantity, 0),
        value: entries.reduce((sum, row) => sum + row.totalValue, 0),
      };
    });

    return {
      period: {
        from: from.toISOString(),
        to: to.toISOString(),
        generatedAt: now.toISOString(),
      },
      cards: {
        orders: orderIds.size,
        quantity,
        deliveredQuantity: completed.reduce(
          (sum, row) => sum + row.quantity,
          0,
        ),
        pendingDelivery: active.reduce((sum, row) => sum + row.quantity, 0),
        billedQuantity,
        pendingQuantity: Math.max(0, quantity - billedQuantity),
        overdue: overdue.length,
        overdueQuantity: overdue.reduce((sum, row) => sum + row.quantity, 0),
        dueSoon: dueSoon.length,
        onTimeRate: completed.length
          ? (onTime.length / completed.length) * 100
          : 0,
        lateRate: delayPopulation
          ? (latePopulation / delayPopulation) * 100
          : 0,
        averageDelayDays,
        productionValue,
        billedValue,
        pendingValue: Math.max(0, productionValue - billedValue),
        atRiskValue: overdue.reduce((sum, row) => sum + row.totalValue, 0),
        averageTicket: orderIds.size ? productionValue / orderIds.size : 0,
        outsourced: rows.filter((row) => row.outsourced).length,
      },
      monthly: [...monthly.entries()].map(([month, data]) => ({
        month,
        scheduled: data.scheduled,
        delivered: data.delivered,
        billed: data.billed,
        pending: data.pending,
        overdue: data.overdue,
        onTime: data.onTime,
        late: data.late,
        orders: data.orders.size,
        productionValue: data.productionValue,
        billedValue: data.billedValue,
        lateRate:
          data.onTime + data.late
            ? (data.late / (data.onTime + data.late)) * 100
            : 0,
      })),
      status: [...byStatus].map(([name, value]) => ({ name, value })),
      category: [...byCategory].map(([name, value]) => ({ name, value })),
      topProducts: [...products.values()]
        .sort((a, b) => b.value - a.value)
        .slice(0, 10),
      delayedProducts: [...products.values()]
        .filter((item) => item.delayedItems > 0)
        .map((item) => ({
          ...item,
          averageDelayDays: item.delayDays / item.delayedItems,
        }))
        .sort(
          (a, b) =>
            b.delayedQuantity - a.delayedQuantity ||
            b.averageDelayDays - a.averageDelayDays,
        )
        .slice(0, 10),
      topCustomers: [...customers.values()]
        .map((item) => ({ ...item, orders: item.orders.size }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 10),
      delayedCustomers: [...customers.values()]
        .filter((item) => item.delayedItems > 0)
        .map((item) => ({
          ...item,
          orders: item.orders.size,
          averageDelayDays: item.delayDays / item.delayedItems,
        }))
        .sort(
          (a, b) =>
            b.delayedItems - a.delayedItems ||
            b.averageDelayDays - a.averageDelayDays,
        )
        .slice(0, 10),
      topMaterials: [...materials.values()]
        .map((item) => ({ ...item, orders: item.orders.size }))
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 10),
      aging,
      attention: overdue
        .sort(
          (a, b) => b.delayDays - a.delayDays || b.totalValue - a.totalValue,
        )
        .slice(0, 8),
      capacities: capacities.map((item) => ({
        ...item,
        capacity: finite(item.capacity),
      })),
    };
  }

  async drilldown(metric: string, filters: DashboardFilters) {
    const { from, to } = this.range(filters);
    const items = await this.findItems(filters, from, to);
    const search = filters.search?.trim().toLocaleLowerCase('pt-BR');
    const filtered = items
      .map((item) => this.decorateItem(item))
      .filter((row) => this.matchesMetric(row, metric))
      .filter((row) => !filters.month || row.month === filters.month)
      .filter(
        (row) =>
          !search ||
          [row.orderNumber, row.customer, row.product]
            .join(' ')
            .toLocaleLowerCase('pt-BR')
            .includes(search),
      )
      .sort(
        (a, b) =>
          b.delayDays - a.delayDays ||
          new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime(),
      );
    const page = Math.max(1, Number(filters.page) || 1);
    const pageSize = Math.min(
      5000,
      Math.max(10, Number(filters.pageSize) || 20),
    );
    const start = (page - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      total: filtered.length,
      page,
      pageSize,
      summary: {
        quantity: filtered.reduce((sum, row) => sum + row.quantity, 0),
        billedQuantity: filtered.reduce(
          (sum, row) => sum + row.billedQuantity,
          0,
        ),
        value: filtered.reduce((sum, row) => sum + row.totalValue, 0),
        atRiskValue: filtered
          .filter((row) => row.isOverdue)
          .reduce((sum, row) => sum + row.totalValue, 0),
        overdue: filtered.filter((row) => row.isOverdue).length,
      },
    };
  }

  async report(filters: DashboardFilters) {
    return this.overview(filters);
  }

  async reportCsv(filters: DashboardFilters) {
    const result = await this.drilldown('all', {
      ...filters,
      page: '1',
      pageSize: '5000',
    });
    const rows = [
      [
        'OS',
        'Cliente',
        'Produto',
        'Categoria',
        'Quantidade',
        'Faturado',
        'Saldo',
        'Prazo',
        'Status',
        'Execução',
        'Dias de atraso',
        'Valor',
      ],
      ...result.items.map((item) => [
        item.orderNumber,
        item.customer,
        item.product,
        getDomainLabel(item.category),
        String(item.quantity),
        String(item.billedQuantity),
        String(item.pendingQuantity),
        item.dueDate.slice(0, 10),
        `${getDomainLabel(item.status)} / ${getDomainLabel(item.billingStatus)}`,
        getProductionOriginLabel(item.outsourced),
        String(item.delayDays),
        String(item.totalValue),
      ]),
    ];
    return rows
      .map((row) =>
        row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(';'),
      )
      .join('\n');
  }

  private range(filters: DashboardFilters) {
    const today = new Date();
    const fallback = new Date(today.getFullYear(), 0, 1);
    const from = this.safeDate(filters.from, fallback);
    const to = this.safeDate(filters.to, today);
    from.setHours(0, 0, 0, 0);
    to.setHours(23, 59, 59, 999);
    return { from, to };
  }

  private safeDate(value: string | undefined, fallback: Date) {
    if (!value) return new Date(fallback);
    const parsed = new Date(`${value}T12:00:00`);
    return Number.isNaN(parsed.getTime()) ? new Date(fallback) : parsed;
  }

  private async findItems(filters: DashboardFilters, from: Date, to: Date) {
    const statuses = this.valuesFromFilter(
      filters.statuses ?? filters.status,
      Object.values(OperationalStatus),
    );
    const categories = this.valuesFromFilter(
      filters.categories ?? filters.category,
      Object.values(ProductCategory),
    );
    const customerIds = this.idValues(filters.customers ?? filters.customerId);
    const productIds = this.idValues(filters.products ?? filters.productId);
    return this.prisma.orderItem.findMany({
      where: {
        order: {
          archivedAt: null,
          ...(customerIds.length ? { customerId: { in: customerIds } } : {}),
        },
        OR: [
          { dueDate: { gte: from, lte: to } },
          { dueDate: null, order: { dueDate: { gte: from, lte: to } } },
        ],
        ...(productIds.length ? { productId: { in: productIds } } : {}),
        ...(categories.length
          ? { product: { category: { in: categories } } }
          : {}),
        ...(statuses.length ? { status: { in: statuses } } : {}),
        ...(filters.outsourced
          ? { outsourced: filters.outsourced === 'true' }
          : {}),
      },
      include: dashboardItemInclude,
      orderBy: [{ dueDate: 'asc' }, { order: { number: 'asc' } }],
    });
  }

  private decorateItem(item: DashboardItem) {
    const due = item.dueDate ?? item.order.dueDate;
    const quantity = finite(item.quantity);
    const billedQuantity = finite(item.billedQuantity);
    const unitValue = finite(item.unitValue);
    const completedAt = item.productionEnd;
    const isClosed = ['COMPLETED', 'CANCELED'].includes(item.status);
    const reference = completedAt ?? new Date();
    const delayDays = Math.max(0, businessDaysBetween(due, reference));
    const isLate =
      item.status === 'COMPLETED' ? delayDays > 0 : !isClosed && delayDays > 0;
    const isOverdue = !isClosed && due < new Date();
    return {
      id: item.id,
      orderId: item.orderId,
      orderNumber: item.order.number,
      customerId: item.order.customerId,
      customer: item.order.customer.name,
      productId: item.productId,
      product: item.product.description,
      category: item.product.category,
      quantity,
      billedQuantity,
      pendingQuantity: Math.max(0, quantity - billedQuantity),
      unitValue,
      totalValue: quantity * unitValue,
      billedValue: billedQuantity * unitValue,
      releaseDate: item.order.releaseDate.toISOString(),
      dueDate: due.toISOString(),
      completedAt: completedAt?.toISOString() ?? null,
      month: due.toISOString().slice(0, 7),
      status: item.status,
      outsourced: item.outsourced,
      deadlineStatus: deadlineStatus(due, completedAt),
      billingStatus: billingStatus(quantity, billedQuantity),
      delayDays,
      isLate,
      isOverdue,
    };
  }

  private matchesMetric(
    row: ReturnType<DashboardService['decorateItem']>,
    metric: string,
  ) {
    switch (metric) {
      case 'production':
        return ['WAITING', 'RELEASED', 'IN_PRODUCTION', 'OUTSOURCED'].includes(
          row.status,
        );
      case 'overdue':
        return row.isOverdue;
      case 'late':
        return row.isLate;
      case 'dueSoon':
        return row.deadlineStatus === 'DUE_SOON';
      case 'billed':
        return row.billedQuantity > 0;
      case 'pending':
        return row.pendingQuantity > 0;
      case 'ontime':
        return row.status === 'COMPLETED' && !row.isLate;
      case 'outsourced':
        return row.outsourced;
      case 'completed':
        return row.status === 'COMPLETED';
      default:
        return true;
    }
  }

  private monthsBetween(from: Date, to: Date) {
    const months: string[] = [];
    const cursor = new Date(from.getFullYear(), from.getMonth(), 1);
    const end = new Date(to.getFullYear(), to.getMonth(), 1);
    while (cursor <= end && months.length < 120) {
      months.push(
        `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`,
      );
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return months;
  }

  private idValues(value?: string) {
    return (value ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter((item) =>
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          item,
        ),
      );
  }

  private valuesFromFilter<T extends string>(
    value: string | undefined,
    allowed: T[],
  ) {
    const accepted = new Set<string>(allowed);
    return (value ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter((item): item is T => accepted.has(item));
  }
}
