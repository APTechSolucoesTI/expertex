import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OperationalStatus, Prisma } from '@prisma/client';
import type { ListQuery } from '@expertex/shared';
import { PrismaService } from '../prisma/prisma.service';
import {
  aggregateOrderStatus,
  billingStatus,
  businessDaysBetween,
  deadlineStatus,
} from '../common/business-rules';

type OrderInput = {
  number: string;
  customerId: string;
  releaseDate: Date;
  dueDate: Date;
  notes?: string;
  items: Array<{
    productId: string;
    quantity: number;
    unitValue: number;
    dueDate?: Date;
    outsourced: boolean;
    notes?: string;
    materials: Array<{ materialId: string; quantity: number; unit: string }>;
  }>;
};

const detailInclude = {
  customer: true,
  items: {
    include: {
      product: true,
      materials: { include: { material: true } },
      events: {
        include: { user: { select: { id: true, name: true } } },
        orderBy: { occurredAt: 'desc' as const },
      },
      billingEntries: { orderBy: { billedAt: 'desc' as const } },
      outsourcing: true,
    },
  },
} satisfies Prisma.OrderInclude;

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}
  async list(query: ListQuery) {
    const where: Prisma.OrderWhereInput = {
      archivedAt: null,
      ...(query.search
        ? {
            OR: [
              { number: { contains: query.search, mode: 'insensitive' } },
              {
                customer: {
                  name: { contains: query.search, mode: 'insensitive' },
                },
              },
              {
                items: {
                  some: {
                    product: {
                      description: {
                        contains: query.search,
                        mode: 'insensitive',
                      },
                    },
                  },
                },
              },
            ],
          }
        : {}),
      ...(query.status
        ? { items: { some: { status: query.status as OperationalStatus } } }
        : {}),
      ...(query.category
        ? { items: { some: { product: { category: query.category } } } }
        : {}),
    };
    const orderBy: Prisma.OrderOrderByWithRelationInput =
      query.sortKey === 'number'
        ? { number: query.sortDirection }
        : query.sortKey === 'releaseDate'
          ? { releaseDate: query.sortDirection }
          : { dueDate: query.sortDirection };
    const [orders, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: detailInclude,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy,
      }),
      this.prisma.order.count({ where }),
    ]);
    return {
      items: orders.map((order) => this.decorate(order)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }
  async detail(id: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: detailInclude,
    });
    if (!order)
      throw new NotFoundException('Ordem de produção não encontrada.');
    return this.decorate(order);
  }
  async create(data: OrderInput, userId?: string) {
    if (data.dueDate < data.releaseDate)
      throw new BadRequestException(
        'O prazo não pode ser anterior à liberação.',
      );
    const createdId = await this.prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          number: data.number,
          customerId: data.customerId,
          releaseDate: data.releaseDate,
          dueDate: data.dueDate,
          notes: data.notes || null,
          createdById: userId,
          updatedById: userId,
          items: {
            create: data.items.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              unitValue: item.unitValue,
              dueDate: item.dueDate ?? data.dueDate,
              outsourced: item.outsourced,
              status: item.outsourced ? 'OUTSOURCED' : 'RELEASED',
              notes: item.notes || null,
              materials: {
                create: item.materials.map((material) => ({
                  materialId: material.materialId,
                  quantity: material.quantity,
                  unit: material.unit,
                })),
              },
            })),
          },
        },
        include: detailInclude,
      });
      await tx.productionEvent.createMany({
        data: created.items.map((item) => ({
          orderItemId: item.id,
          newStatus: item.status,
          userId,
          note: 'Ordem criada',
        })),
      });
      await tx.auditLog.create({
        data: {
          userId,
          action: 'CREATE',
          entity: 'Order',
          entityId: created.id,
          newValue: { number: created.number },
        },
      });
      return created.id;
    });
    return this.detail(createdId);
  }
  async changeStatus(
    itemId: string,
    next: OperationalStatus,
    note: string | undefined,
    userId?: string,
  ) {
    const item = await this.prisma.orderItem.findUnique({
      where: { id: itemId },
    });
    if (!item) throw new NotFoundException('Item não encontrado.');
    const allowed: Record<OperationalStatus, OperationalStatus[]> = {
      WAITING: ['RELEASED', 'CANCELED'],
      RELEASED: ['IN_PRODUCTION', 'OUTSOURCED', 'CANCELED'],
      IN_PRODUCTION: ['COMPLETED', 'OUTSOURCED', 'CANCELED'],
      OUTSOURCED: ['IN_PRODUCTION', 'COMPLETED', 'CANCELED'],
      COMPLETED: ['IN_PRODUCTION'],
      CANCELED: ['WAITING'],
    };
    if (!allowed[item.status].includes(next))
      throw new BadRequestException('Transição de produção não permitida.');
    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const updated = await tx.orderItem.update({
        where: { id: itemId },
        data: {
          status: next,
          productionStart:
            next === 'IN_PRODUCTION' && !item.productionStart ? now : undefined,
          productionEnd:
            next === 'COMPLETED'
              ? now
              : next === 'IN_PRODUCTION'
                ? null
                : undefined,
          outsourced: next === 'OUTSOURCED' ? true : item.outsourced,
        },
      });
      await tx.productionEvent.create({
        data: {
          orderItemId: itemId,
          previousStatus: item.status,
          newStatus: next,
          note,
          userId,
        },
      });
      await tx.auditLog.create({
        data: {
          userId,
          action: 'CHANGE_STATUS',
          entity: 'OrderItem',
          entityId: itemId,
          oldValue: { status: item.status },
          newValue: { status: next, note },
        },
      });
      return updated;
    });
  }
  async bill(
    itemId: string,
    quantity: number,
    amount: number | undefined,
    note: string | undefined,
    userId?: string,
  ) {
    if (quantity <= 0)
      throw new BadRequestException('A quantidade faturada deve ser positiva.');
    const item = await this.prisma.orderItem.findUnique({
      where: { id: itemId },
    });
    if (!item) throw new NotFoundException('Item não encontrado.');
    const next = Number(item.billedQuantity) + quantity;
    if (next > Number(item.quantity))
      throw new BadRequestException(
        'A quantidade faturada excede a quantidade do item.',
      );
    return this.prisma.$transaction(async (tx) => {
      const entry = await tx.billingEntry.create({
        data: {
          orderItemId: itemId,
          quantity,
          amount,
          billedAt: new Date(),
          note,
        },
      });
      await tx.orderItem.update({
        where: { id: itemId },
        data: { billedQuantity: next },
      });
      await tx.auditLog.create({
        data: {
          userId,
          action: 'BILL',
          entity: 'OrderItem',
          entityId: itemId,
          oldValue: { billedQuantity: Number(item.billedQuantity) },
          newValue: { billedQuantity: next, amount },
        },
      });
      return entry;
    });
  }
  async archive(id: string, userId?: string) {
    await this.detail(id);
    const order = await this.prisma.order.update({
      where: { id },
      data: { archivedAt: new Date(), updatedById: userId },
    });
    await this.prisma.auditLog.create({
      data: { userId, action: 'ARCHIVE', entity: 'Order', entityId: id },
    });
    return order;
  }
  private decorate<
    T extends Prisma.OrderGetPayload<{ include: typeof detailInclude }>,
  >(order: T) {
    const items = order.items.map((item) => ({
      ...item,
      quantity: Number(item.quantity),
      unitValue: Number(item.unitValue),
      billedQuantity: Number(item.billedQuantity),
      deadlineStatus: deadlineStatus(
        item.dueDate ?? order.dueDate,
        item.productionEnd,
      ),
      businessDays: businessDaysBetween(
        order.releaseDate,
        item.dueDate ?? order.dueDate,
      ),
      billingStatus: billingStatus(
        Number(item.quantity),
        Number(item.billedQuantity),
      ),
      materials: item.materials.map((link) => ({
        ...link,
        quantity: Number(link.quantity),
      })),
    }));
    return {
      ...order,
      operationalStatus: aggregateOrderStatus(items.map((item) => item.status)),
      totalValue: items.reduce(
        (sum, item) => sum + item.quantity * item.unitValue,
        0,
      ),
      totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
      billedQuantity: items.reduce((sum, item) => sum + item.billedQuantity, 0),
      items,
    };
  }
}
