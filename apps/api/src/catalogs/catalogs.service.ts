import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  ProductCategory,
  MaterialType,
  MaterialUsage,
} from '@prisma/client';
import { materialUsageFilter } from './material-usage';
import { type ListQuery } from '@expertex/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CatalogsService {
  constructor(private readonly prisma: PrismaService) {}
  async customers(query: ListQuery) {
    const where: Prisma.CustomerWhereInput = query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' } },
            { tradeName: { contains: query.search, mode: 'insensitive' } },
            { code: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: [this.customerSort(query), { id: 'asc' }],
      }),
      this.prisma.customer.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }
  createCustomer(data: {
    name: string;
    tradeName?: string;
    notes?: string;
    active: boolean;
  }) {
    return this.prisma.customer.create({
      data: {
        ...data,
        tradeName: data.tradeName || null,
        notes: data.notes || null,
      },
    });
  }
  async updateCustomer(
    id: string,
    data: {
      name?: string;
      tradeName?: string;
      notes?: string;
      active?: boolean;
    },
  ) {
    await this.customer(id);
    return this.prisma.customer.update({
      where: { id },
      data: {
        ...data,
        tradeName:
          data.tradeName === undefined ? undefined : data.tradeName || null,
        notes: data.notes === undefined ? undefined : data.notes || null,
      },
    });
  }
  async customer(id: string) {
    const item = await this.prisma.customer.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Cliente não encontrado.');
    return item;
  }
  archiveCustomer(id: string) {
    return this.prisma.customer.update({
      where: { id },
      data: { active: false },
    });
  }

  async thirdParties(query: ListQuery) {
    const where: Prisma.ThirdPartyWhereInput = query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' } },
            { code: { contains: query.search, mode: 'insensitive' } },
            { contact: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.thirdParty.findMany({
        where,
        orderBy: { name: 'asc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.thirdParty.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  async thirdPartyOptions(search = '', page?: number) {
    const where: Prisma.ThirdPartyWhereInput = {
      active: true,
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' as const } },
              { code: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const args = {
      where,
      select: { id: true, code: true, name: true },
      orderBy: [{ name: 'asc' as const }, { id: 'asc' as const }],
      take: 30,
    };
    if (page === undefined) return this.prisma.thirdParty.findMany(args);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.thirdParty.findMany({ ...args, skip: (page - 1) * 30 }),
      this.prisma.thirdParty.count({ where }),
    ]);
    return { items, total, page, pageSize: 30 };
  }

  async createThirdParty(
    data: {
      name: string;
      legalName?: string;
      document?: string;
      contact?: string;
      phone?: string;
      email?: string;
      notes?: string;
      active: boolean;
    },
    userId?: string,
  ) {
    const duplicate = await this.prisma.thirdParty.findFirst({
      where: { name: { equals: data.name, mode: 'insensitive' } },
    });
    if (duplicate)
      throw new ConflictException('Este terceiro já está cadastrado.');
    try {
      return await this.prisma.$transaction(async (tx) => {
        const party = await tx.thirdParty.create({
          data: {
            ...data,
            legalName: data.legalName || null,
            document: data.document || null,
            contact: data.contact || null,
            phone: data.phone || null,
            email: data.email || null,
            notes: data.notes || null,
          },
        });
        await tx.auditLog.create({
          data: {
            userId,
            action: 'CREATE',
            entity: 'ThirdParty',
            entityId: party.id,
            newValue: { code: party.code, name: party.name },
          },
        });
        return party;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException('Este terceiro já está cadastrado.');
      throw error;
    }
  }

  async updateThirdParty(
    id: string,
    data: Partial<{
      name: string;
      legalName: string;
      document: string;
      contact: string;
      phone: string;
      email: string;
      notes: string;
      active: boolean;
    }>,
    userId?: string,
  ) {
    const current = await this.prisma.thirdParty.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Terceiro não encontrado.');
    if (data.name && data.name.toLowerCase() !== current.name.toLowerCase()) {
      const duplicate = await this.prisma.thirdParty.findFirst({
        where: {
          name: { equals: data.name, mode: 'insensitive' },
          NOT: { id },
        },
      });
      if (duplicate)
        throw new ConflictException('Este terceiro já está cadastrado.');
    }
    try {
      return await this.prisma.$transaction(async (tx) => {
        const updated = await tx.thirdParty.update({
          where: { id },
          data: {
            ...data,
            legalName:
              data.legalName === undefined ? undefined : data.legalName || null,
            document:
              data.document === undefined ? undefined : data.document || null,
            contact:
              data.contact === undefined ? undefined : data.contact || null,
            phone: data.phone === undefined ? undefined : data.phone || null,
            email: data.email === undefined ? undefined : data.email || null,
            notes: data.notes === undefined ? undefined : data.notes || null,
          },
        });
        await tx.auditLog.create({
          data: {
            userId,
            action: 'UPDATE',
            entity: 'ThirdParty',
            entityId: id,
            oldValue: { name: current.name, active: current.active },
            newValue: { name: updated.name, active: updated.active },
          },
        });
        return updated;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException('Este terceiro já está cadastrado.');
      throw error;
    }
  }

  async products(query: ListQuery) {
    const where: Prisma.ProductWhereInput = {
      ...(query.category ? { category: query.category } : {}),
      ...(query.search
        ? {
            OR: [
              { description: { contains: query.search, mode: 'insensitive' } },
              { sku: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        include: { skuFamily: true },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: [this.productSort(query), { id: 'asc' }],
      }),
      this.prisma.product.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }
  createProduct(data: {
    description: string;
    category: ProductCategory;
    unit: string;
    defaultLeadDays?: number;
    notes?: string;
    active: boolean;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const family = await tx.productSkuFamily.update({
        where: { category: data.category },
        data: { nextSequence: { increment: 1 } },
        select: { id: true, prefix: true, nextSequence: true, active: true },
      });
      if (!family.active)
        throw new BadRequestException(
          'A família de SKU selecionada está inativa.',
        );
      const sequence = family.nextSequence - 1;
      const sku = `${family.prefix}-${String(sequence).padStart(3, '0')}`;
      return tx.product.create({
        data: {
          ...data,
          sku,
          skuSequence: sequence,
          skuFamilyId: family.id,
          notes: data.notes || null,
        },
        include: { skuFamily: true },
      });
    });
  }
  async updateProduct(
    id: string,
    data: Partial<{
      description: string;
      category: ProductCategory;
      unit: string;
      defaultLeadDays: number;
      notes: string;
      active: boolean;
    }>,
  ) {
    const current = await this.product(id);
    if (data.category && data.category !== current.category)
      throw new BadRequestException(
        'A categoria estrutural e o SKU não podem ser alterados no produto. Use a ressincronização da família em Configurações.',
      );
    const editable = { ...data };
    delete editable.category;
    return this.prisma.product.update({
      where: { id },
      data: {
        ...editable,
        notes: data.notes === undefined ? undefined : data.notes || null,
      },
      include: { skuFamily: true },
    });
  }
  async product(id: string) {
    const item = await this.prisma.product.findUnique({
      where: { id },
      include: { skuFamily: true },
    });
    if (!item) throw new NotFoundException('Produto não encontrado.');
    return item;
  }
  archiveProduct(id: string) {
    return this.prisma.product.update({
      where: { id },
      data: { active: false },
    });
  }

  async materials(query: ListQuery) {
    const product = query.productId
      ? await this.prisma.product.findUnique({
          where: { id: query.productId },
          select: { category: true },
        })
      : null;
    if (query.productId && !product)
      throw new NotFoundException('Produto não encontrado.');
    const where: Prisma.MaterialWhereInput = query.search
      ? {
          OR: [
            { description: { contains: query.search, mode: 'insensitive' } },
            { code: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {};
    Object.assign(
      where,
      materialUsageFilter(query.materialUsage, product?.category),
      product ? { active: true } : {},
    );
    const [items, total] = await this.prisma.$transaction([
      this.prisma.material.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: [this.materialSort(query), { id: 'asc' }],
      }),
      this.prisma.material.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }
  createMaterial(data: {
    usage?: MaterialUsage;
    code: string;
    description: string;
    type: MaterialType;
    unit: string;
    notes?: string;
    active: boolean;
  }) {
    return this.prisma.material.create({
      data: { ...data, notes: data.notes || null },
    });
  }
  async updateMaterial(
    id: string,
    data: Partial<{
      usage: MaterialUsage;
      code: string;
      description: string;
      type: MaterialType;
      unit: string;
      notes: string;
      active: boolean;
    }>,
  ) {
    await this.material(id);
    return this.prisma.material.update({
      where: { id },
      data: { ...data, notes: data.notes || null },
    });
  }
  async material(id: string) {
    const item = await this.prisma.material.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Material não encontrado.');
    return item;
  }
  archiveMaterial(id: string) {
    return this.prisma.material.update({
      where: { id },
      data: { active: false },
    });
  }

  private customerSort(
    query: ListQuery,
  ): Prisma.CustomerOrderByWithRelationInput {
    return query.sortKey === 'code'
      ? { code: query.sortDirection }
      : query.sortKey === 'createdAt'
        ? { createdAt: query.sortDirection }
        : { name: query.sortDirection };
  }
  private productSort(
    query: ListQuery,
  ): Prisma.ProductOrderByWithRelationInput {
    return query.sortKey === 'sku'
      ? { sku: query.sortDirection }
      : query.sortKey === 'category'
        ? { category: query.sortDirection }
        : { description: query.sortDirection };
  }
  private materialSort(
    query: ListQuery,
  ): Prisma.MaterialOrderByWithRelationInput {
    return query.sortKey === 'code'
      ? { code: query.sortDirection }
      : query.sortKey === 'type'
        ? { type: query.sortDirection }
        : { description: query.sortDirection };
  }
}
