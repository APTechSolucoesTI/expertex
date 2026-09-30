import {
  BadRequestException,
  ForbiddenException,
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
  delayBusinessDays,
  dateOnlyInLocalTime,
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
    thirdPartyId?: string;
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
      outsourcing: { include: { thirdParty: true } },
    },
  },
} satisfies Prisma.OrderInclude;

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}
  async list(query: ListQuery, canViewFinancial = false) {
    const statuses = (query.status ?? '')
      .split(',')
      .filter((status): status is OperationalStatus =>
        Object.values(OperationalStatus).includes(status as OperationalStatus),
      );
    const from = query.from ? new Date(`${query.from}T00:00:00`) : undefined;
    const to = query.to ? new Date(`${query.to}T23:59:59.999`) : undefined;
    const dueDateFilter: Prisma.DateTimeFilter = {
      ...(from ? { gte: from } : {}),
      ...(to ? { lte: to } : {}),
    };
    const itemFilter: Prisma.OrderItemWhereInput = {
      ...(statuses.length ? { status: { in: statuses } } : {}),
      ...(query.category ? { product: { category: query.category } } : {}),
    };
    const conditions: Prisma.OrderWhereInput[] = [];
    if (from || to) {
      conditions.push({
        OR: [
          { dueDate: dueDateFilter },
          { items: { some: { dueDate: dueDateFilter } } },
        ],
      });
    }
    if (query.search) {
      conditions.push({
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
      });
    }
    if (statuses.length || query.category) {
      conditions.push({ items: { some: itemFilter } });
    }
    const where: Prisma.OrderWhereInput = {
      archivedAt: null,
      ...(conditions.length ? { AND: conditions } : {}),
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
      items: orders.map((order) => this.decorate(order, canViewFinancial)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }
  async detail(id: string, canViewFinancial = false) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: detailInclude,
    });
    if (!order)
      throw new NotFoundException('Ordem de produção não encontrada.');
    return this.decorate(order, canViewFinancial);
  }
  async create(
    data: OrderInput,
    userId?: string,
    canSetFinancialValues = false,
  ) {
    if (data.dueDate < data.releaseDate)
      throw new BadRequestException(
        'O prazo não pode ser anterior à liberação.',
      );
    const thirdPartyIds = [
      ...new Set(
        data.items
          .filter((item) => item.outsourced)
          .map((item) => item.thirdPartyId),
      ),
    ];
    if (thirdPartyIds.some((id) => !id))
      throw new BadRequestException(
        'Selecione um terceiro para cada item terceirizado.',
      );
    const thirdParties = await this.prisma.thirdParty.findMany({
      where: { id: { in: thirdPartyIds as string[] }, active: true },
      select: { id: true, name: true },
    });
    if (thirdParties.length !== thirdPartyIds.length)
      throw new BadRequestException(
        'Um dos terceiros selecionados está inativo ou não existe.',
      );
    const thirdPartyNames = new Map(
      thirdParties.map((party) => [party.id, party.name]),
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
              unitValue: canSetFinancialValues ? item.unitValue : 0,
              dueDate: item.dueDate ?? data.dueDate,
              outsourced: item.outsourced,
              ...(item.outsourced && item.thirdPartyId
                ? {
                    outsourcing: {
                      create: {
                        thirdPartyId: item.thirdPartyId,
                        supplier: thirdPartyNames.get(item.thirdPartyId),
                      },
                    },
                  }
                : {}),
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
    return this.detail(createdId, canSetFinancialValues);
  }
  async changeStatus(
    itemId: string,
    next: OperationalStatus,
    note: string | undefined,
    userId?: string,
    canCancel = false,
    thirdPartyId?: string,
  ) {
    const item = await this.prisma.orderItem.findUnique({
      where: { id: itemId },
      include: { outsourcing: true },
    });
    if (!item) throw new NotFoundException('Item não encontrado.');
    if ((next === 'CANCELED' || item.status === 'CANCELED') && !canCancel)
      throw new ForbiddenException(
        'Somente o administrativo pode cancelar ou reabrir uma ordem.',
      );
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
    let thirdParty: { id: string; name: string } | null = null;
    if (next === 'OUTSOURCED') {
      const selectedId = thirdPartyId ?? item.outsourcing?.thirdPartyId;
      if (!selectedId)
        throw new BadRequestException(
          'Selecione o terceiro antes de terceirizar o item.',
        );
      thirdParty = await this.prisma.thirdParty.findFirst({
        where: { id: selectedId, active: true },
        select: { id: true, name: true },
      });
      if (!thirdParty)
        throw new BadRequestException(
          'O terceiro selecionado está inativo ou não existe.',
        );
    }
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
      if (thirdParty) {
        await tx.outsourcing.upsert({
          where: { orderItemId: itemId },
          update: { thirdPartyId: thirdParty.id, supplier: thirdParty.name },
          create: {
            orderItemId: itemId,
            thirdPartyId: thirdParty.id,
            supplier: thirdParty.name,
          },
        });
      }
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
  async updateFinancial(itemId: string, unitValue: number, userId?: string) {
    const item = await this.prisma.orderItem.findUnique({
      where: { id: itemId },
      select: { id: true, unitValue: true },
    });
    if (!item) throw new NotFoundException('Item não encontrado.');
    const updated = await this.prisma.orderItem.update({
      where: { id: itemId },
      data: { unitValue },
    });
    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'UPDATE_FINANCIAL',
        entity: 'OrderItem',
        entityId: itemId,
        oldValue: { unitValue: Number(item.unitValue) },
        newValue: { unitValue },
      },
    });
    return updated;
  }
  async cancel(id: string, userId?: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: { items: { select: { id: true, status: true } } },
    });
    if (!order)
      throw new NotFoundException('Ordem de produção não encontrada.');
    const activeItems = order.items.filter(
      (item) => item.status !== 'CANCELED',
    );
    if (!activeItems.length)
      throw new BadRequestException('Esta ordem já está cancelada.');
    await this.prisma.$transaction(async (tx) => {
      await tx.orderItem.updateMany({
        where: { id: { in: activeItems.map((item) => item.id) } },
        data: { status: 'CANCELED' },
      });
      await tx.productionEvent.createMany({
        data: activeItems.map((item) => ({
          orderItemId: item.id,
          previousStatus: item.status,
          newStatus: OperationalStatus.CANCELED,
          note: 'Ordem cancelada pelo administrativo',
          userId,
        })),
      });
      await tx.auditLog.create({
        data: {
          userId,
          action: 'CANCEL',
          entity: 'Order',
          entityId: id,
          oldValue: { statuses: activeItems.map((item) => item.status) },
          newValue: { status: 'CANCELED' },
        },
      });
    });
    return { id, status: 'CANCELED' };
  }
  async archive(id: string, userId?: string) {
    await this.detail(id, true);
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
  >(order: T, canViewFinancial: boolean) {
    const now = new Date();
    const items = order.items.map((item) => {
      const dueDate = dateOnlyInLocalTime(item.dueDate ?? order.dueDate);
      const completedAt =
        item.status === 'COMPLETED'
          ? (item.productionEnd ??
            item.events.find((event) => event.newStatus === 'COMPLETED')
              ?.occurredAt ??
            item.updatedAt)
          : null;
      return {
        ...item,
        quantity: Number(item.quantity),
        unitValue: Number(item.unitValue),
        billedQuantity: Number(item.billedQuantity),
        deadlineStatus:
          item.status === 'CANCELED'
            ? 'CANCELED'
            : deadlineStatus(dueDate, completedAt, now),
        delayBusinessDays:
          item.status === 'CANCELED'
            ? 0
            : delayBusinessDays(dueDate, completedAt, now),
        businessDays: businessDaysBetween(
          dateOnlyInLocalTime(order.releaseDate),
          dueDate,
        ),
        billingStatus: billingStatus(
          Number(item.quantity),
          Number(item.billedQuantity),
        ),
        materials: item.materials.map((link) => ({
          ...link,
          quantity: Number(link.quantity),
        })),
      };
    });
    const totalValue = items.reduce(
      (sum, item) => sum + item.quantity * item.unitValue,
      0,
    );
    const billedQuantity = items.reduce(
      (sum, item) => sum + item.billedQuantity,
      0,
    );
    return {
      ...order,
      financialAccess: canViewFinancial,
      operationalStatus: aggregateOrderStatus(items.map((item) => item.status)),
      totalValue: canViewFinancial ? totalValue : null,
      totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
      billedQuantity: canViewFinancial ? billedQuantity : null,
      items: items.map((item) =>
        canViewFinancial
          ? item
          : {
              ...item,
              unitValue: null,
              billedQuantity: null,
              billingStatus: null,
              billingEntries: [],
            },
      ),
    };
  }
}
