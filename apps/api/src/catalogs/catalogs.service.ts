import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ProductCategory, MaterialType } from '@prisma/client';
import type { ListQuery } from '@expertex/shared';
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
        orderBy: this.customerSort(query),
      }),
      this.prisma.customer.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }
  createCustomer(data: {
    name: string;
    tradeName?: string;
    code?: string;
    notes?: string;
    active: boolean;
  }) {
    return this.prisma.customer.create({
      data: {
        ...data,
        tradeName: data.tradeName || null,
        code: data.code || null,
        notes: data.notes || null,
      },
    });
  }
  async updateCustomer(
    id: string,
    data: {
      name?: string;
      tradeName?: string;
      code?: string;
      notes?: string;
      active?: boolean;
    },
  ) {
    await this.customer(id);
    return this.prisma.customer.update({
      where: { id },
      data: {
        ...data,
        tradeName: data.tradeName || null,
        code: data.code || null,
        notes: data.notes || null,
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
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: this.productSort(query),
      }),
      this.prisma.product.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }
  createProduct(data: {
    sku: string;
    description: string;
    category: ProductCategory;
    unit: string;
    defaultLeadDays?: number;
    notes?: string;
    active: boolean;
  }) {
    return this.prisma.product.create({
      data: { ...data, notes: data.notes || null },
    });
  }
  async updateProduct(
    id: string,
    data: Partial<{
      sku: string;
      description: string;
      category: ProductCategory;
      unit: string;
      defaultLeadDays: number;
      notes: string;
      active: boolean;
    }>,
  ) {
    await this.product(id);
    return this.prisma.product.update({
      where: { id },
      data: { ...data, notes: data.notes || null },
    });
  }
  async product(id: string) {
    const item = await this.prisma.product.findUnique({ where: { id } });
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
    const where: Prisma.MaterialWhereInput = query.search
      ? {
          OR: [
            { description: { contains: query.search, mode: 'insensitive' } },
            { code: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.material.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: this.materialSort(query),
      }),
      this.prisma.material.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }
  createMaterial(data: {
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
