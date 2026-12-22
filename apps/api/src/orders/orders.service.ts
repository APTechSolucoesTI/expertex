import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OperationalStatus, Prisma, ProductCategory } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { validateHardwareLinks } from './hardware';
import {
  productionStage,
  orderProductionStage,
  allocateOrderTotal,
  sumOrderItemTotals,
  outsourcingStage,
  type ListQuery,
  type OrderEditInput,
} from '@expertex/shared';
import { PrismaService } from '../prisma/prisma.service';
import { validateMaterialHold } from './material-hold';
import { categoryView } from './category-view';
import {
  materialUsageFilter,
  compatibleMaterialUsage,
} from '../catalogs/material-usage';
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
  totalValue?: number;
  distributeTotal?: boolean;
  items: Array<{
    clientId?: string;
    parentClientId?: string | null;
    productId: string;
    quantity: number;
    unitValue: number;
    lineTotal?: number;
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
    orderBy: [{ createdAt: 'asc' as const }, { id: 'asc' as const }],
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
  async setMaterialHold(id: string, reason: string | null, userId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        await this.lockMaterialHold(tx, id, true);
        const order = await tx.order.findFirst({
          where: { id, archivedAt: null },
          include: { items: { select: { status: true } } },
        });
        if (!order) throw new NotFoundException('Ordem não encontrada.');
        const text = validateMaterialHold(
          reason,
          order.items.map((item) => item.status),
        );
        const updated = await tx.order.update({
          where: { id },
          data: {
            materialHoldReason: text,
            materialHoldAt: text ? (order.materialHoldAt ?? new Date()) : null,
            updatedById: userId,
          },
          select: { id: true, materialHoldReason: true, materialHoldAt: true },
        });
        await tx.auditLog.create({
          data: {
            userId,
            action: text ? 'MATERIAL_HOLD' : 'RESUME_MATERIAL_HOLD',
            entity: 'Order',
            entityId: id,
            oldValue: { reason: order.materialHoldReason },
            newValue: { reason: text },
          },
        });
        return updated;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }
  private async lockMaterialHold(
    tx: Prisma.TransactionClient,
    id: string,
    allowPaused = false,
  ) {
    const rows = await tx.$queryRaw<
      Array<{ material_hold_reason: string | null }>
    >`SELECT material_hold_reason FROM orders WHERE id = ${id}::uuid FOR UPDATE`;
    if (!allowPaused && rows[0]?.material_hold_reason)
      throw new BadRequestException(
        'Retome a OP pausada por falta de material antes de alterar sua etapa.',
      );
  }
  async editOptions(
    resource: 'customers' | 'products' | 'materials',
    query: ListQuery,
  ) {
    const skip = (query.page - 1) * query.pageSize;
    const search = {
      contains: query.search ?? '',
      mode: 'insensitive' as const,
    };
    if (resource === 'customers') {
      const where = {
        active: true,
        OR: [{ name: search }, { code: search }, { tradeName: search }],
      };
      const [items, total] = await this.prisma.$transaction([
        this.prisma.customer.findMany({
          where,
          select: { id: true, name: true, code: true, tradeName: true },
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          skip,
          take: query.pageSize,
        }),
        this.prisma.customer.count({ where }),
      ]);
      return { items, total, page: query.page, pageSize: query.pageSize };
    }
    if (resource === 'products') {
      const where = {
        active: true,
        ...(query.category ? { category: query.category } : {}),
        OR: [{ description: search }, { sku: search }],
      };
      const [items, total] = await this.prisma.$transaction([
        this.prisma.product.findMany({
          where,
          select: {
            id: true,
            description: true,
            sku: true,
            unit: true,
            category: true,
          },
          orderBy: [{ description: 'asc' }, { id: 'asc' }],
          skip,
          take: query.pageSize,
        }),
        this.prisma.product.count({ where }),
      ]);
      return { items, total, page: query.page, pageSize: query.pageSize };
    }
    const product = query.productId
      ? await this.prisma.product.findUnique({
          where: { id: query.productId },
          select: { category: true },
        })
      : null;
    if (query.productId && !product)
      throw new NotFoundException('Produto não encontrado.');
    const where = {
      active: true,
      OR: [{ description: search }, { code: search }],
      ...materialUsageFilter(query.materialUsage, product?.category),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.material.findMany({
        where,
        select: { id: true, description: true, code: true, unit: true },
        orderBy: [{ description: 'asc' }, { id: 'asc' }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.material.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }
  async list(query: ListQuery, canViewFinancial = false) {
    const requestedStatuses = (query.status ?? '').split(',').filter(Boolean);
    const wantsHold = requestedStatuses.includes('MATERIAL_HOLD');
    const statuses = requestedStatuses.filter(
      (status) => status !== 'MATERIAL_HOLD',
    );
    if (
      statuses.some(
        (status) =>
          ![...Object.values(OperationalStatus), 'BILLED'].includes(status),
      )
    )
      throw new BadRequestException('Etapa de produção inválida.');
    const from = query.from ? new Date(`${query.from}T00:00:00Z`) : undefined;
    const to = query.to ? new Date(`${query.to}T00:00:00Z`) : undefined;
    const categoryFilter: Prisma.OrderItemWhereInput = query.category
      ? { product: { category: query.category } }
      : {};
    const dueDateFilter: Prisma.DateTimeFilter = {
      ...(from ? { gte: from } : {}),
      ...(to ? { lte: to } : {}),
    };
    const itemFilter: Prisma.OrderItemWhereInput = {
      ...(statuses.length && query.view !== 'production'
        ? {
            OR: statuses.map((status): Prisma.OrderItemWhereInput =>
              status === 'BILLED'
                ? {
                    status: 'COMPLETED',
                    billedQuantity: {
                      gte: this.prisma.orderItem.fields.quantity,
                    },
                  }
                : status === 'COMPLETED' && query.view === 'production'
                  ? {
                      status: 'COMPLETED',
                      billedQuantity: {
                        lt: this.prisma.orderItem.fields.quantity,
                      },
                    }
                  : { status: status as OperationalStatus },
            ),
          }
        : {}),
      ...(query.category ? { product: { category: query.category } } : {}),
    };
    const conditions: Prisma.OrderWhereInput[] = [];
    if (query.view === 'production')
      conditions.push({
        items: {
          none: { ...categoryFilter, outsourced: true },
          some: { ...categoryFilter, status: { not: 'CANCELED' } },
        },
      });
    if (query.view === 'third-parties')
      conditions.push(
        { items: { some: { ...categoryFilter, outsourced: true } } },
        { items: { some: { ...categoryFilter, status: { not: 'CANCELED' } } } },
      );
    if (query.view === 'canceled')
      conditions.push({ items: { every: { status: 'CANCELED' }, some: {} } });
    if (query.view === 'calendar')
      conditions.push({ items: { some: { status: { not: 'CANCELED' } } } });
    if (from || to) {
      conditions.push(
        query.view === 'calendar' && !query.category
          ? { dueDate: dueDateFilter }
          : query.view === 'calendar'
            ? {
                items: {
                  some: {
                    ...categoryFilter,
                    OR: [
                      { dueDate: dueDateFilter },
                      { dueDate: null, order: { dueDate: dueDateFilter } },
                    ],
                  },
                },
              }
            : {
                OR: [
                  { dueDate: dueDateFilter },
                  { items: { some: { dueDate: dueDateFilter } } },
                ],
              },
      );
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
    if (query.category)
      conditions.push({
        items: { some: { product: { category: query.category } } },
      });
    const statusStart = conditions.length;
    if (statuses.length && query.view !== 'production') {
      conditions.push({ items: { some: itemFilter } });
    }
    if (query.view === 'production' && statuses.length) {
      conditions.push({
        OR: statuses.map((stage): Prisma.OrderWhereInput => {
          if (stage === 'BILLED' || stage === 'COMPLETED')
            return {
              items: {
                every: {
                  OR: [
                    ...(query.category ? [{ NOT: categoryFilter }] : []),
                    { status: 'CANCELED' },
                    {
                      status: 'COMPLETED',
                      ...(stage === 'BILLED'
                        ? {
                            billedQuantity: {
                              gte: this.prisma.orderItem.fields.quantity,
                            },
                          }
                        : {}),
                    },
                  ],
                },
                some: {
                  ...categoryFilter,
                  status: 'COMPLETED',
                  ...(stage === 'COMPLETED'
                    ? {
                        billedQuantity: {
                          lt: this.prisma.orderItem.fields.quantity,
                        },
                      }
                    : {}),
                },
              },
            };
          const earlier: OperationalStatus[] =
            stage === 'IN_PRODUCTION'
              ? ['WAITING', 'RELEASED']
              : stage === 'RELEASED'
                ? ['WAITING']
                : [];
          return {
            items: {
              some: { ...categoryFilter, status: stage as OperationalStatus },
              none: { ...categoryFilter, status: { in: earlier } },
            },
          };
        }),
      });
    }
    if (wantsHold) {
      const stageConditions = conditions.splice(statusStart);
      conditions.push(
        statuses.length
          ? {
              OR: [
                { materialHoldReason: { not: null } },
                { AND: stageConditions },
              ],
            }
          : { materialHoldReason: { not: null } },
      );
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
        orderBy: [orderBy, { id: 'asc' }],
      }),
      this.prisma.order.count({ where }),
    ]);
    return {
      items: orders.map((order) => {
        const allItems = order.items;
        const selected = categoryView(allItems, query.category);
        const partial = selected.length !== allItems.length;
        const decorated = this.decorate(
          { ...order, items: selected },
          canViewFinancial,
        );
        if (!query.category) return decorated;
        const items = decorated.items;
        return {
          ...decorated,
          items,
          ...(query.view === 'calendar'
            ? {
                dueDate:
                  selected
                    .map((item) => item.dueDate ?? order.dueDate)
                    .filter(
                      (date) => (!from || date >= from) && (!to || date <= to),
                    )
                    .sort((a, b) => a.getTime() - b.getTime())[0] ??
                  order.dueDate,
              }
            : {}),
          categoryScope: query.category,
          partialCategoryView: partial,
          overallStatus: aggregateOrderStatus(
            allItems.map((item) => item.status),
          ),
          totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
          // Um total fixo da OP não pertence a uma categoria sem regra de rateio.
          totalValue:
            !canViewFinancial || (partial && order.fixedTotal !== null)
              ? null
              : partial
                ? items.reduce(
                    (sum, item) =>
                      sum +
                      Number(
                        item.lineTotal ??
                          item.quantity * Number(item.unitValue),
                      ),
                    0,
                  )
                : decorated.totalValue,
          billedQuantity: canViewFinancial
            ? items.reduce((sum, item) => sum + Number(item.billedQuantity), 0)
            : null,
        };
      }),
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
    const hasItemTotals = data.items.some(
      (item) => item.lineTotal !== undefined,
    );
    if (
      (data.totalValue !== undefined || hasItemTotals) &&
      !canSetFinancialValues
    )
      throw new ForbiddenException(
        'Seu perfil não permite definir valores financeiros.',
      );
    if (
      hasItemTotals &&
      data.items.some((item) => item.lineTotal === undefined)
    )
      throw new BadRequestException('Informe o valor de todos os itens.');
    const explicitTotals = hasItemTotals
      ? data.items.map((item) => item.lineTotal!)
      : undefined;
    if (
      explicitTotals &&
      data.totalValue !== undefined &&
      sumOrderItemTotals(explicitTotals) !== data.totalValue
    )
      throw new BadRequestException(
        'O total do pedido deve ser igual à soma dos valores dos itens.',
      );
    const lineTotals =
      explicitTotals ??
      (data.totalValue !== undefined
        ? allocateOrderTotal(
            data.totalValue,
            data.items.map((item) => item.quantity),
          )
        : undefined);
    const itemUnitValues = data.items.map((item, index) =>
      lineTotals
        ? new Prisma.Decimal(lineTotals[index])
            .div(item.quantity)
            .toDecimalPlaces(2)
        : new Prisma.Decimal(
            data.totalValue !== undefined
              ? 0
              : canSetFinancialValues
                ? item.unitValue
                : 0,
          ),
    );
    if (itemUnitValues.some((value) => value.gt('999999999999.99')))
      throw new BadRequestException(
        'O valor unitário calculado excede o limite. Revise os valores e as quantidades dos itens.',
      );
    const outsourcedItems = data.items.filter((item) => item.outsourced);
    if (
      outsourcedItems.length &&
      (outsourcedItems.length !== data.items.length ||
        new Set(outsourcedItems.map((item) => item.thirdPartyId)).size !== 1)
    )
      throw new BadRequestException(
        'A terceirização deve abranger a ordem inteira, com o mesmo terceiro.',
      );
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
      const products = await tx.product.findMany({
        where: { id: { in: data.items.map((item) => item.productId) } },
        select: { id: true, category: true, unit: true },
      });
      const materials = await tx.material.findMany({
        where: {
          id: {
            in: data.items.flatMap((item) =>
              item.materials.map((link) => link.materialId),
            ),
          },
        },
        select: { id: true, usage: true, active: true },
      });
      const itemIds = data.items.map(() => randomUUID());
      const clientIds = new Map(
        data.items.flatMap((item, index) =>
          item.clientId ? [[item.clientId, itemIds[index]] as const] : [],
        ),
      );
      const hardwareLinks = data.items.map((item, index) => ({
        id: itemIds[index],
        category:
          products.find((product) => product.id === item.productId)?.category ??
          '',
        parentItemId: item.parentClientId
          ? clientIds.get(item.parentClientId)
          : null,
      }));
      if (
        data.items.some(
          (item) => item.parentClientId && !clientIds.has(item.parentClientId),
        )
      )
        throw new BadRequestException(
          'Selecione um item desta OP para vincular a ferragem.',
        );
      validateHardwareLinks(hardwareLinks);
      for (const item of data.items) {
        const product = products.find((row) => row.id === item.productId);
        if (!product) throw new BadRequestException('Produto não encontrado.');
        for (const link of item.materials) {
          const material = materials.find((row) => row.id === link.materialId);
          if (
            !material ||
            !material.active ||
            !compatibleMaterialUsage(material.usage, product.category)
          )
            throw new BadRequestException(
              'O material selecionado não está disponível para a categoria do produto. Selecione um material compatível ou de uso comum.',
            );
        }
      }
      const created = await tx.order.create({
        data: {
          number: data.number,
          customerId: data.customerId,
          releaseDate: data.releaseDate,
          dueDate: data.dueDate,
          notes: data.notes || null,
          fixedTotal: null,
          createdById: userId,
          updatedById: userId,
          items: {
            create: data.items.map((item, index) => ({
              id: itemIds[index],
              unit:
                products.find((product) => product.id === item.productId)
                  ?.category === 'HARDWARE'
                  ? 'M'
                  : null,
              productId: item.productId,
              quantity: item.quantity,
              unitValue: itemUnitValues[index],
              lineTotal: lineTotals?.[index] ?? null,
              dueDate: item.dueDate ?? data.dueDate,
              outsourced: item.outsourced,
              ...(item.outsourced && item.thirdPartyId
                ? {
                    outsourcing: {
                      create: {
                        thirdPartyId: item.thirdPartyId,
                        supplier: thirdPartyNames.get(item.thirdPartyId),
                        stage: 'CUTTING',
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
      for (const link of hardwareLinks.filter((link) => link.parentItemId))
        await tx.orderItem.update({
          where: { id: link.id },
          data: { parentItemId: link.parentItemId },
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
          newValue: {
            number: created.number,
            totalValue: data.totalValue,
            distributeTotal: data.distributeTotal ?? false,
          },
        },
      });
      return created.id;
    });
    return this.detail(createdId, canSetFinancialValues);
  }
  async update(id: string, data: OrderEditInput, userId: string) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const current = await tx.order.findUnique({
            where: { id },
            include: {
              items: { include: { materials: true, outsourcing: true } },
            },
          });
          if (!current || current.archivedAt)
            throw new NotFoundException('Ordem de produção não encontrada.');
          if (current.updatedAt.toISOString() !== data.expectedUpdatedAt)
            throw new ConflictException(
              'Esta ordem foi alterada por outra pessoa. Feche a edição, atualize a página e tente novamente.',
            );
          const newItems = data.items.filter((item) => item.newHardware);
          if (
            current.items.some(
              (existing) =>
                !data.items.some(
                  (item) => item.id === existing.id && !item.newHardware,
                ),
            ) ||
            data.items.some(
              (item) =>
                !item.newHardware &&
                !current.items.some((existing) => existing.id === item.id),
            ) ||
            newItems.some((item) =>
              current.items.some((existing) => existing.id === item.id),
            )
          )
            throw new BadRequestException(
              'A edição deve manter os itens existentes desta ordem.',
            );
          if (
            newItems.length &&
            current.items.every((item) => item.status === 'CANCELED')
          )
            throw new BadRequestException(
              'Uma OP cancelada não pode receber novas ferragens.',
            );

          if (
            data.customerId !== current.customerId &&
            !(await tx.customer.findFirst({
              where: { id: data.customerId, active: true },
              select: { id: true },
            }))
          )
            throw new BadRequestException('Selecione um cliente ativo.');
          const productIds = [
            ...new Set(data.items.map((item) => item.productId)),
          ];
          const products = await tx.product.findMany({
            where: { id: { in: productIds } },
            select: { id: true, active: true, category: true },
          });
          const materialIds = [
            ...new Set(
              data.items.flatMap((item) =>
                item.materials.map((link) => link.materialId),
              ),
            ),
          ];
          const materials = await tx.material.findMany({
            where: { id: { in: materialIds } },
            select: { id: true, active: true, usage: true },
          });
          validateHardwareLinks(
            data.items.map((item) => ({
              id: item.id,
              category:
                products.find((product) => product.id === item.productId)
                  ?.category ?? '',
              parentItemId:
                item.parentItemId === undefined
                  ? current.items.find((existing) => existing.id === item.id)
                      ?.parentItemId
                  : item.parentItemId,
            })),
          );
          for (const item of data.items) {
            const existing = current.items.find((row) => row.id === item.id);
            const product = products.find((row) => row.id === item.productId);
            if (
              !product ||
              (!product.active && existing?.productId !== item.productId)
            )
              throw new BadRequestException('Selecione um produto ativo.');
            if (item.newHardware && product.category !== 'HARDWARE')
              throw new BadRequestException(
                'Somente ferragens podem ser acrescentadas nesta edição.',
              );
            if (Number(existing?.billedQuantity ?? 0) > item.quantity)
              throw new BadRequestException(
                'A quantidade não pode ser menor que a já faturada.',
              );
            if (
              Number(existing?.billedQuantity ?? 0) > 0 &&
              existing?.productId !== item.productId
            )
              throw new BadRequestException(
                'Não é possível trocar o produto de um item já faturado.',
              );
            for (const link of item.materials) {
              const material = materials.find(
                (row) => row.id === link.materialId,
              );
              if (
                !material ||
                (!material.active &&
                  !existing?.materials.some(
                    (row) => row.materialId === link.materialId,
                  ))
              )
                throw new BadRequestException('Selecione materiais ativos.');
              const historical =
                existing?.productId === item.productId &&
                existing.materials.some(
                  (row) => row.materialId === link.materialId,
                );
              if (
                !historical &&
                !compatibleMaterialUsage(material.usage, product.category)
              )
                throw new BadRequestException(
                  'O material não é compatível com a categoria do produto. Selecione outro material ou remova a associação.',
                );
            }
          }
          const oldValue = {
            number: current.number,
            customerId: current.customerId,
            releaseDate: current.releaseDate.toISOString().slice(0, 10),
            dueDate: current.dueDate.toISOString().slice(0, 10),
            notes: current.notes,
            items: current.items.map((item) => ({
              id: item.id,
              parentItemId: item.parentItemId,
              unit: item.unit,
              thirdPartyId: item.outsourcing?.thirdPartyId ?? null,
              productId: item.productId,
              quantity: Number(item.quantity),
              dueDate: item.dueDate?.toISOString().slice(0, 10) ?? '',
              notes: item.notes,
              materials: item.materials.map((link) => ({
                materialId: link.materialId,
                quantity: Number(link.quantity),
                unit: link.unit,
              })),
            })),
          };
          const outsourcedItems = current.items.filter(
            (item) => item.outsourced,
          );
          const thirdParty = data.thirdPartyId
            ? await tx.thirdParty.findUnique({
                where: { id: data.thirdPartyId },
                select: { id: true, name: true, active: true },
              })
            : null;
          if (
            data.thirdPartyId &&
            (!outsourcedItems.length ||
              !thirdParty ||
              (!thirdParty.active &&
                outsourcedItems.some(
                  (item) => item.outsourcing?.thirdPartyId !== thirdParty.id,
                )))
          )
            throw new BadRequestException(
              'Selecione um terceiro ativo para a ordem terceirizada.',
            );
          const updated = await tx.order.update({
            where: { id },
            data: {
              number: data.number,
              customerId: data.customerId,
              releaseDate: new Date(`${data.releaseDate}T00:00:00Z`),
              dueDate: new Date(`${data.dueDate}T00:00:00Z`),
              notes: data.notes || null,
              updatedById: userId,
            },
            select: { id: true, updatedAt: true },
          });
          for (const item of data.items) {
            if (item.newHardware) {
              const outsourcing = current.items.find(
                (existing) =>
                  existing.outsourced && existing.status !== 'CANCELED',
              )?.outsourcing;
              await tx.orderItem.create({
                data: {
                  id: item.id,
                  orderId: id,
                  productId: item.productId,
                  parentItemId: item.parentItemId,
                  quantity: item.quantity,
                  unit: 'M',
                  unitValue: 0,
                  lineTotal: 0,
                  dueDate: item.dueDate
                    ? new Date(`${item.dueDate}T00:00:00Z`)
                    : new Date(`${data.dueDate}T00:00:00Z`),
                  notes: item.notes || null,
                  status: outsourcing ? 'OUTSOURCED' : 'RELEASED',
                  outsourced: !!outsourcing,
                  ...(outsourcing
                    ? {
                        outsourcing: {
                          create: {
                            thirdPartyId:
                              thirdParty?.id ?? outsourcing.thirdPartyId,
                            supplier: thirdParty?.name ?? outsourcing.supplier,
                            stage: 'CUTTING',
                          },
                        },
                      }
                    : {}),
                  materials: { create: item.materials },
                },
              });
              await tx.productionEvent.create({
                data: {
                  orderItemId: item.id,
                  newStatus: outsourcing ? 'OUTSOURCED' : 'RELEASED',
                  userId,
                  note: 'Ferragem acrescentada à OP',
                },
              });
              continue;
            }
            await tx.orderItem.update({
              where: { id: item.id },
              data: {
                productId: item.productId,
                parentItemId: item.parentItemId,
                unit:
                  current.items.find((existing) => existing.id === item.id)
                    ?.productId === item.productId
                    ? undefined
                    : products.find((product) => product.id === item.productId)
                          ?.category === 'HARDWARE'
                      ? 'M'
                      : null,
                quantity: item.quantity,
                dueDate: item.dueDate
                  ? new Date(`${item.dueDate}T00:00:00Z`)
                  : null,
                notes: item.notes || null,
                materials: { deleteMany: {}, create: item.materials },
              },
            });
          }
          if (thirdParty) {
            for (const item of outsourcedItems) {
              await tx.outsourcing.upsert({
                where: { orderItemId: item.id },
                update: {
                  thirdPartyId: thirdParty.id,
                  supplier: thirdParty.name,
                },
                create: {
                  orderItemId: item.id,
                  thirdPartyId: thirdParty.id,
                  supplier: thirdParty.name,
                },
              });
            }
          }
          const newValue = {
            number: data.number,
            customerId: data.customerId,
            releaseDate: data.releaseDate,
            dueDate: data.dueDate,
            notes: data.notes,
            items: data.items,
            thirdPartyId: data.thirdPartyId ?? null,
          };
          await tx.auditLog.create({
            data: {
              userId,
              action: 'UPDATE',
              entity: 'Order',
              entityId: id,
              oldValue,
              newValue,
            },
          });
          return updated;
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          timeout: 15000,
        },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      )
        throw new ConflictException(
          'A ordem foi atualizada durante a edição. Atualize a página antes de tentar novamente.',
        );
      throw error;
    }
  }

  async changeStatus(
    itemId: string,
    next: OperationalStatus,
    note: string | undefined,
    userId?: string,
    canCancel = false,
    thirdPartyId?: string,
  ) {
    if (next === 'OUTSOURCED') {
      const target = await this.prisma.orderItem.findUnique({
        where: { id: itemId },
        select: { orderId: true },
      });
      if (!target) throw new NotFoundException('Item não encontrado.');
      if (!thirdPartyId)
        throw new BadRequestException('Selecione o terceiro responsável.');
      return this.outsource(target.orderId, thirdPartyId, userId);
    }
    const item = await this.prisma.orderItem.findUnique({
      where: { id: itemId },
      include: { outsourcing: true, product: { select: { category: true } } },
    });
    if (!item) throw new NotFoundException('Item não encontrado.');
    if (item.outsourced && next === 'COMPLETED')
      return this.receive(item.orderId, userId, item.product.category, item.id);
    if (item.outsourced && next === 'IN_PRODUCTION')
      throw new BadRequestException(
        'Ordens terceirizadas são acompanhadas na aba Terceiros.',
      );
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
    return this.prisma.$transaction(async (tx) => {
      await this.lockMaterialHold(tx, item.orderId, next === 'CANCELED');
      const now = new Date();
      const updated = await tx.orderItem.updateMany({
        where: { id: itemId, status: item.status, updatedAt: item.updatedAt },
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
          outsourced: item.outsourced,
        },
      });
      if (updated.count !== 1)
        throw new BadRequestException(
          'O item mudou. Atualize a página antes de alterar sua etapa.',
        );
      if (
        next === 'CANCELED' &&
        !(await tx.orderItem.count({
          where: {
            orderId: item.orderId,
            status: { notIn: ['CANCELED', 'COMPLETED'] },
          },
        }))
      ) {
        await tx.order.update({
          where: { id: item.orderId },
          data: { materialHoldReason: null, materialHoldAt: null },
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
      return {
        id: item.id,
        orderId: item.orderId,
        status: next,
      };
    });
  }
  async changeOrderStatus(
    id: string,
    next: 'RELEASED' | 'IN_PRODUCTION' | 'COMPLETED',
    userId?: string,
    category?: ProductCategory,
  ) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          await this.lockMaterialHold(tx, id);
          const order = await tx.order.findFirst({
            where: { id, archivedAt: null },
            include: {
              items: { include: { product: { select: { category: true } } } },
            },
          });
          if (!order) throw new NotFoundException('Ordem não encontrada.');
          if (order.materialHoldReason)
            throw new BadRequestException(
              'Retome a OP antes de alterar sua etapa.',
            );
          const active = categoryView(order.items, category).filter(
            (item) => item.status !== 'CANCELED',
          );
          if (!active.length || active.some((item) => item.outsourced))
            throw new BadRequestException(
              'Esta movimentação é exclusiva de pedidos em produção interna.',
            );
          const current = orderProductionStage(
            active.map((item) => ({
              status: item.status,
              quantity: Number(item.quantity),
              billedQuantity: Number(item.billedQuantity),
            })),
          );
          const nextStage: Record<string, string> = {
            WAITING: 'RELEASED',
            RELEASED: 'IN_PRODUCTION',
            IN_PRODUCTION: 'COMPLETED',
          };
          if (nextStage[current] !== next)
            throw new BadRequestException(
              'O pedido mudou de etapa. Atualize a página e tente novamente.',
            );
          const now = new Date();
          for (const item of active.filter((item) => item.status === current)) {
            const updated = await tx.orderItem.updateMany({
              where: {
                id: item.id,
                status: item.status,
                updatedAt: item.updatedAt,
                outsourced: false,
              },
              data: {
                status: next,
                productionStart:
                  next === 'IN_PRODUCTION' && !item.productionStart
                    ? now
                    : undefined,
                productionEnd: next === 'COMPLETED' ? now : undefined,
              },
            });
            if (updated.count !== 1)
              throw new BadRequestException(
                'O pedido mudou. Atualize a página e tente novamente.',
              );
            await tx.productionEvent.create({
              data: {
                orderItemId: item.id,
                previousStatus: item.status,
                newStatus: next,
                note: 'Movimentação do pedido inteiro pelo Kanban',
                userId,
              },
            });
          }
          await tx.order.update({
            where: { id },
            data: { updatedById: userId },
          });
          await tx.auditLog.create({
            data: {
              userId,
              action: 'CHANGE_ORDER_STATUS',
              entity: 'Order',
              entityId: id,
              oldValue: { stage: current },
              newValue: {
                stage: next,
                category: category ?? 'ALL',
                note: 'Itens adiantados e cancelados foram preservados.',
              },
            },
          });
          return { id, stage: next };
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      )
        throw new BadRequestException(
          'O pedido foi atualizado por outra operação. Atualize a página e tente novamente.',
        );
      throw error;
    }
  }

  async outsource(id: string, thirdPartyId: string, userId?: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockMaterialHold(tx, id);
      const order = await tx.order.findFirst({
        where: { id, archivedAt: null },
        include: { items: true },
      });
      if (!order) throw new NotFoundException('Ordem não encontrada.');
      const active = order.items.filter((item) => item.status !== 'CANCELED');
      if (
        !active.length ||
        active.some(
          (item) =>
            item.outsourced ||
            !['WAITING', 'RELEASED', 'IN_PRODUCTION'].includes(item.status),
        )
      )
        throw new BadRequestException(
          'Somente ordens ainda em produção interna podem ser terceirizadas.',
        );
      const party = await tx.thirdParty.findFirst({
        where: { id: thirdPartyId, active: true },
        select: { id: true, name: true },
      });
      if (!party)
        throw new BadRequestException(
          'O terceiro selecionado está inativo ou não existe.',
        );
      const now = new Date();
      for (const item of active) {
        const updated = await tx.orderItem.updateMany({
          where: { id: item.id, status: item.status, outsourced: false },
          data: { status: 'OUTSOURCED', outsourced: true },
        });
        if (updated.count !== 1)
          throw new BadRequestException(
            'A ordem mudou. Atualize a página e tente novamente.',
          );
        await tx.outsourcing.upsert({
          where: { orderItemId: item.id },
          create: {
            orderItemId: item.id,
            thirdPartyId: party.id,
            supplier: party.name,
            sentAt: now,
          },
          update: {
            thirdPartyId: party.id,
            supplier: party.name,
            sentAt: now,
            returnedAt: null,
          },
        });
        await tx.productionEvent.create({
          data: {
            orderItemId: item.id,
            previousStatus: item.status,
            newStatus: 'OUTSOURCED',
            note: 'Ordem inteira enviada ao terceiro',
            userId,
          },
        });
      }
      await tx.order.update({ where: { id }, data: { updatedById: userId } });
      await tx.auditLog.create({
        data: {
          userId,
          action: 'OUTSOURCE_ORDER',
          entity: 'Order',
          entityId: id,
          newValue: {
            thirdPartyId: party.id,
            items: active.length,
            sentAt: now.toISOString(),
          },
        },
      });
      return { id, stage: 'SENT' };
    });
  }

  async transferToProduction(
    id: string,
    status: 'RELEASED' | 'IN_PRODUCTION' | 'COMPLETED',
    userId?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockMaterialHold(tx, id);
      const order = await tx.order.findFirst({
        where: { id, archivedAt: null },
        include: { items: { include: { outsourcing: true } } },
      });
      if (!order) throw new NotFoundException('Ordem não encontrada.');
      const active = order.items.filter((item) => item.status !== 'CANCELED');
      if (!active.length || !active.some((item) => item.outsourced))
        throw new BadRequestException(
          'A ordem já está em produção própria ou foi cancelada.',
        );
      const outsourced = order.items.filter((item) => item.outsourced);
      const now = new Date();
      for (const item of outsourced) {
        const next = item.status === 'CANCELED' ? item.status : status;
        const updated = await tx.orderItem.updateMany({
          where: { id: item.id, outsourced: true, updatedAt: item.updatedAt },
          data: {
            outsourced: false,
            status: next,
            ...(next !== 'CANCELED' && {
              productionStart:
                next === 'RELEASED' ? null : (item.productionStart ?? now),
              productionEnd:
                next === 'COMPLETED' ? (item.productionEnd ?? now) : null,
            }),
          },
        });
        if (updated.count !== 1)
          throw new BadRequestException(
            'A ordem mudou. Atualize a página e tente novamente.',
          );
        await tx.productionEvent.create({
          data: {
            orderItemId: item.id,
            previousStatus: item.status,
            newStatus: next,
            note:
              'Transferido para produção própria' +
              (item.outsourcing?.supplier
                ? ` (terceiro anterior: ${item.outsourcing.supplier})`
                : ''),
            userId,
          },
        });
      }
      await tx.auditLog.create({
        data: {
          userId,
          action: 'TRANSFER_TO_PRODUCTION',
          entity: 'Order',
          entityId: id,
          oldValue: outsourced.map((item) => ({
            id: item.id,
            status: item.status,
            productionStart: item.productionStart?.toISOString() ?? null,
            productionEnd: item.productionEnd?.toISOString() ?? null,
            outsourcing: item.outsourcing && {
              ...item.outsourcing,
              sentAt: item.outsourcing.sentAt?.toISOString() ?? null,
              expectedReturn:
                item.outsourcing.expectedReturn?.toISOString() ?? null,
              returnedAt: item.outsourcing.returnedAt?.toISOString() ?? null,
            },
          })),
          newValue: { status, outsourced: false, items: outsourced.length },
        },
      });
      await tx.outsourcing.deleteMany({
        where: { orderItemId: { in: outsourced.map((item) => item.id) } },
      });
      await tx.order.update({ where: { id }, data: { updatedById: userId } });
      return { id, stage: status };
    });
  }

  async changeOutsourcingStage(
    id: string,
    stage: 'CUTTING' | 'SENT',
    userId?: string,
    category?: ProductCategory,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockMaterialHold(tx, id);
      const order = await tx.order.findFirst({
        where: { id, archivedAt: null },
        include: {
          items: {
            include: {
              outsourcing: true,
              product: { select: { category: true } },
            },
          },
        },
      });
      if (!order) throw new NotFoundException('Ordem não encontrada.');
      const active = categoryView(order.items, category).filter(
        (item) => item.status !== 'CANCELED' && item.status !== 'COMPLETED',
      );
      if (
        !active.length ||
        active.some((item) => !item.outsourced || !item.outsourcing) ||
        active.every((item) => item.billedQuantity.gte(item.quantity))
      )
        throw new BadRequestException(
          'Somente ordens terceirizadas com envio ou corte em andamento podem mudar esta etapa.',
        );
      if (active.every((item) => item.outsourcing!.stage === stage))
        return { id, stage };
      const now = new Date();
      await tx.outsourcing.updateMany({
        where: { orderItemId: { in: active.map((item) => item.id) } },
        data: { stage, sentAt: stage === 'SENT' ? now : null },
      });
      await tx.order.update({ where: { id }, data: { updatedById: userId } });
      await tx.auditLog.create({
        data: {
          userId,
          action: 'CHANGE_OUTSOURCING_STAGE',
          entity: 'Order',
          entityId: id,
          oldValue: active.map((item) => ({
            id: item.id,
            stage: item.outsourcing!.stage,
            sentAt: item.outsourcing!.sentAt,
          })),
          newValue: { stage, category: category ?? 'ALL' },
        },
      });
      return { id, stage };
    });
  }

  async receive(
    id: string,
    userId?: string,
    category?: ProductCategory,
    itemId?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockMaterialHold(tx, id);
      const order = await tx.order.findFirst({
        where: { id, archivedAt: null },
        include: {
          items: {
            include: {
              outsourcing: true,
              product: { select: { category: true } },
            },
          },
        },
      });
      if (!order) throw new NotFoundException('Ordem não encontrada.');
      const active = categoryView(order.items, category).filter(
        (item) => item.status !== 'CANCELED' && (!itemId || item.id === itemId),
      );
      if (
        !active.length ||
        !active.some((item) => item.outsourced) ||
        active.some((item) => item.outsourcing?.stage === 'CUTTING') ||
        active.every((item) => item.status === 'COMPLETED')
      )
        throw new BadRequestException(
          'Esta ordem não possui recebimento pendente de terceiro.',
        );
      const now = new Date();
      for (const item of active.filter((item) => item.status !== 'COMPLETED')) {
        const updated = await tx.orderItem.updateMany({
          where: { id: item.id, status: item.status },
          data: { status: 'COMPLETED', productionEnd: now },
        });
        if (updated.count !== 1)
          throw new BadRequestException(
            'A ordem mudou. Atualize a página e tente novamente.',
          );
        await tx.outsourcing.updateMany({
          where: { orderItemId: item.id },
          data: { returnedAt: now },
        });
        await tx.productionEvent.create({
          data: {
            orderItemId: item.id,
            previousStatus: item.status,
            newStatus: 'COMPLETED',
            note: 'Recebido novamente do terceiro',
            userId,
          },
        });
      }
      await tx.order.update({ where: { id }, data: { updatedById: userId } });
      await tx.auditLog.create({
        data: {
          userId,
          action: 'RECEIVE_OUTSOURCING',
          entity: 'Order',
          entityId: id,
          newValue: {
            returnedAt: now.toISOString(),
            category: category ?? 'ALL',
          },
        },
      });
      return { id, stage: 'RECEIVED' };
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
    if (item.status === 'CANCELED')
      throw new BadRequestException(
        'Uma ordem cancelada não pode ser faturada.',
      );
    const next = item.billedQuantity.plus(quantity);
    if (next.gt(item.quantity))
      throw new BadRequestException(
        'A quantidade faturada excede a quantidade do item.',
      );
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.orderItem.updateMany({
        where: {
          id: itemId,
          billedQuantity: item.billedQuantity,
          status: { not: 'CANCELED' },
        },
        data: { billedQuantity: next },
      });
      if (claimed.count !== 1)
        throw new BadRequestException(
          'O faturamento foi atualizado por outra pessoa. Atualize a ordem e tente novamente.',
        );
      const entry = await tx.billingEntry.create({
        data: {
          orderItemId: itemId,
          quantity,
          amount,
          billedAt: new Date(),
          note,
        },
      });
      await tx.auditLog.create({
        data: {
          userId,
          action: 'BILL',
          entity: 'OrderItem',
          entityId: itemId,
          oldValue: { billedQuantity: Number(item.billedQuantity) },
          newValue: { billedQuantity: Number(next), amount },
        },
      });
      return entry;
    });
  }
  async updateFinancial(itemId: string, unitValue: number, userId?: string) {
    const item = await this.prisma.orderItem.findUnique({
      where: { id: itemId },
      select: {
        id: true,
        unitValue: true,
        lineTotal: true,
        order: { select: { fixedTotal: true } },
      },
    });
    if (!item) throw new NotFoundException('Item não encontrado.');
    if (item.order.fixedTotal !== null)
      throw new BadRequestException(
        'O valor está definido no pedido, sem distribuição entre os itens.',
      );
    const updated = await this.prisma.orderItem.update({
      where: { id: itemId },
      data: { unitValue, lineTotal: null },
    });
    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'UPDATE_FINANCIAL',
        entity: 'OrderItem',
        entityId: itemId,
        oldValue: {
          unitValue: Number(item.unitValue),
          lineTotal: item.lineTotal === null ? null : Number(item.lineTotal),
        },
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
      await this.lockMaterialHold(tx, id, true);
      await tx.order.update({
        where: { id },
        data: {
          materialHoldReason: null,
          materialHoldAt: null,
          updatedById: userId,
        },
      });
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
          oldValue: {
            statuses: activeItems.map((item) => item.status),
            materialHoldReason: order.materialHoldReason,
          },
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
  private decorate(
    order: Prisma.OrderGetPayload<{ include: typeof detailInclude }>,
    canViewFinancial: boolean,
  ) {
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
        product: { ...item.product, unit: item.unit ?? item.product.unit },
        dueDate: item.dueDate ?? order.dueDate,
        quantity: Number(item.quantity),
        unitValue:
          item.lineTotal === null
            ? Number(item.unitValue)
            : item.lineTotal.div(item.quantity).toDecimalPlaces(2).toNumber(),
        lineTotal: item.lineTotal === null ? null : Number(item.lineTotal),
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
        boardStage:
          item.outsourced &&
          item.status !== 'CANCELED' &&
          item.billedQuantity.gte(item.quantity)
            ? 'BILLED'
            : productionStage(
                item.status,
                Number(item.quantity),
                Number(item.billedQuantity),
              ),
        materials: item.materials.map((link) => ({
          ...link,
          quantity: Number(link.quantity),
        })),
      };
    });
    const totalValue =
      order.fixedTotal ??
      items.reduce(
        (sum, item) =>
          sum.plus(
            item.lineTotal ??
              new Prisma.Decimal(item.quantity).mul(item.unitValue),
          ),
        new Prisma.Decimal(0),
      );
    const billedQuantity = items.reduce(
      (sum, item) => sum + item.billedQuantity,
      0,
    );
    return {
      ...order,
      financialAccess: canViewFinancial,
      pricingMode: order.fixedTotal === null ? 'ITEMS' : 'ORDER_TOTAL',
      fixedTotal:
        canViewFinancial && order.fixedTotal !== null
          ? Number(order.fixedTotal)
          : null,
      outsourced: items.some((item) => item.outsourced),
      outsourcingStage: outsourcingStage(items),
      boardStage:
        items.some((item) => item.status !== 'CANCELED') &&
        items
          .filter((item) => item.status !== 'CANCELED')
          .every((item) => item.boardStage === 'BILLED')
          ? 'BILLED'
          : orderProductionStage(items),
      operationalStatus: aggregateOrderStatus(items.map((item) => item.status)),
      totalValue: canViewFinancial ? Number(totalValue) : null,
      totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
      billedQuantity: canViewFinancial ? billedQuantity : null,
      items: items.map((item) =>
        canViewFinancial
          ? item
          : {
              ...item,
              unitValue: null,
              lineTotal: null,
              billedQuantity: null,
              billingStatus: null,
              billingEntries: [],
            },
      ),
    };
  }
}
