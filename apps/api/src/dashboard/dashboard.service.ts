import { Injectable } from '@nestjs/common';
import { ProductCategory } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { billingStatus, deadlineStatus } from '../common/business-rules';

type Filters = {
  from?: string;
  to?: string;
  customerId?: string;
  category?: ProductCategory;
  status?: string;
  outsourced?: string;
};
@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}
  async overview(filters: Filters) {
    const from = filters.from
      ? new Date(filters.from)
      : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const to = filters.to ? new Date(filters.to) : new Date();
    to.setHours(23, 59, 59, 999);
    const items = await this.prisma.orderItem.findMany({
      where: {
        order: {
          archivedAt: null,
          releaseDate: { gte: from, lte: to },
          ...(filters.customerId ? { customerId: filters.customerId } : {}),
        },
        ...(filters.category
          ? { product: { category: filters.category } }
          : {}),
        ...(filters.status ? { status: filters.status as never } : {}),
        ...(filters.outsourced
          ? { outsourced: filters.outsourced === 'true' }
          : {}),
      },
      include: {
        order: { include: { customer: true } },
        product: true,
        materials: { include: { material: true } },
      },
    });
    const value = items.reduce(
      (sum, item) => sum + Number(item.quantity) * Number(item.unitValue),
      0,
    );
    const billedValue = items.reduce(
      (sum, item) => sum + Number(item.billedQuantity) * Number(item.unitValue),
      0,
    );
    const overdue = items.filter(
      (item) =>
        deadlineStatus(
          item.dueDate ?? item.order.dueDate,
          item.productionEnd,
        ) === 'OVERDUE',
    );
    const completed = items.filter((item) => item.status === 'COMPLETED');
    const onTime = completed.filter(
      (item) =>
        !deadlineStatus(
          item.dueDate ?? item.order.dueDate,
          item.productionEnd,
        ).includes('LATE'),
    );
    const byMonth = new Map<
      string,
      { produced: number; billed: number; pending: number }
    >();
    const byStatus = new Map<string, number>();
    const byCategory = new Map<string, number>();
    const products = new Map<
      string,
      { label: string; quantity: number; value: number }
    >();
    const customers = new Map<
      string,
      { label: string; quantity: number; value: number; orders: Set<string> }
    >();
    const materials = new Map<
      string,
      { label: string; quantity: number; orders: Set<string> }
    >();
    for (const item of items) {
      const month = (item.dueDate ?? item.order.dueDate)
        .toISOString()
        .slice(0, 7);
      const bucket = byMonth.get(month) ?? {
        produced: 0,
        billed: 0,
        pending: 0,
      };
      bucket.produced +=
        item.status === 'COMPLETED' ? Number(item.quantity) : 0;
      bucket.billed += Number(item.billedQuantity);
      bucket.pending += Math.max(
        0,
        Number(item.quantity) - Number(item.billedQuantity),
      );
      byMonth.set(month, bucket);
      byStatus.set(
        item.status,
        (byStatus.get(item.status) ?? 0) + Number(item.quantity),
      );
      byCategory.set(
        item.product.category,
        (byCategory.get(item.product.category) ?? 0) + Number(item.quantity),
      );
      const product = products.get(item.productId) ?? {
        label: item.product.description,
        quantity: 0,
        value: 0,
      };
      product.quantity += Number(item.quantity);
      product.value += Number(item.quantity) * Number(item.unitValue);
      products.set(item.productId, product);
      const customer = customers.get(item.order.customerId) ?? {
        label: item.order.customer.name,
        quantity: 0,
        value: 0,
        orders: new Set<string>(),
      };
      customer.quantity += Number(item.quantity);
      customer.value += Number(item.quantity) * Number(item.unitValue);
      customer.orders.add(item.orderId);
      customers.set(item.order.customerId, customer);
      for (const link of item.materials) {
        const material = materials.get(link.materialId) ?? {
          label: `${link.material.code} — ${link.material.description}`,
          quantity: 0,
          orders: new Set<string>(),
        };
        material.quantity += Number(link.quantity);
        material.orders.add(item.orderId);
        materials.set(link.materialId, material);
      }
    }
    const capacities = await this.prisma.productionCapacity.findMany({
      where: { date: { gte: from, lte: to } },
      orderBy: { date: 'asc' },
    });
    return {
      cards: {
        orders: new Set(items.map((item) => item.orderId)).size,
        quantity: items.reduce((sum, item) => sum + Number(item.quantity), 0),
        pendingQuantity: items.reduce(
          (sum, item) =>
            sum +
            Math.max(0, Number(item.quantity) - Number(item.billedQuantity)),
          0,
        ),
        overdue: overdue.length,
        dueSoon: items.filter(
          (item) =>
            deadlineStatus(
              item.dueDate ?? item.order.dueDate,
              item.productionEnd,
            ) === 'DUE_SOON',
        ).length,
        onTimeRate: completed.length
          ? Math.round((onTime.length / completed.length) * 1000) / 10
          : 0,
        productionValue: value,
        billedValue,
        pendingValue: value - billedValue,
        averageTicket: items.length
          ? value / new Set(items.map((item) => item.orderId)).size
          : 0,
        outsourced: items.filter((item) => item.outsourced).length,
      },
      productionByMonth: [...byMonth]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, data]) => ({ month, ...data })),
      status: [...byStatus].map(([name, value]) => ({ name, value })),
      category: [...byCategory].map(([name, value]) => ({ name, value })),
      topProducts: [...products.values()]
        .sort((a, b) => b.value - a.value)
        .slice(0, 10),
      topCustomers: [...customers.values()]
        .map((item) => ({ ...item, orders: item.orders.size }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 10),
      topMaterials: [...materials.values()]
        .map((item) => ({ ...item, orders: item.orders.size }))
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 10),
      capacities: capacities.map((item) => ({
        ...item,
        capacity: Number(item.capacity),
      })),
    };
  }
  async drilldown(metric: string, filters: Filters) {
    const data = await this.prisma.order.findMany({
      where: {
        archivedAt: null,
        ...(filters.customerId ? { customerId: filters.customerId } : {}),
        ...(metric === 'overdue'
          ? {
              items: {
                some: {
                  status: { notIn: ['COMPLETED', 'CANCELED'] },
                  dueDate: { lt: new Date() },
                },
              },
            }
          : {}),
      },
      include: { customer: true, items: { include: { product: true } } },
      take: 100,
      orderBy: { dueDate: 'asc' },
    });
    return { items: data, total: data.length };
  }
  async report(filters: Filters) {
    return this.overview(filters);
  }
  async reportCsv(filters: Filters) {
    const dateFilter =
      filters.from || filters.to
        ? {
            releaseDate: {
              ...(filters.from ? { gte: new Date(filters.from) } : {}),
              ...(filters.to ? { lte: new Date(filters.to) } : {}),
            },
          }
        : {};
    const orders = await this.prisma.order.findMany({
      where: { archivedAt: null, ...dateFilter },
      include: { customer: true, items: { include: { product: true } } },
      orderBy: { dueDate: 'asc' },
    });
    const rows = [
      [
        'OS',
        'Cliente',
        'Produto',
        'Categoria',
        'Quantidade',
        'Faturado',
        'Prazo',
        'Status',
      ],
    ];
    for (const order of orders)
      for (const item of order.items)
        rows.push([
          order.number,
          order.customer.name,
          item.product.description,
          item.product.category,
          String(item.quantity),
          String(item.billedQuantity),
          (item.dueDate ?? order.dueDate).toISOString().slice(0, 10),
          `${item.status}/${billingStatus(Number(item.quantity), Number(item.billedQuantity))}`,
        ]);
    return rows
      .map((row) =>
        row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(';'),
      )
      .join('\n');
  }
}
