import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}
  users() {
    return this.prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        active: true,
        lastAccessAt: true,
        createdAt: true,
        roles: { include: { role: true } },
      },
      orderBy: { name: 'asc' },
    });
  }
  async createUser(data: {
    name: string;
    email: string;
    password: string;
    active: boolean;
    roleIds: string[];
  }) {
    return this.prisma.user.create({
      data: {
        name: data.name,
        email: data.email.toLowerCase(),
        passwordHash: await this.auth.hashPassword(data.password),
        active: data.active,
        roles: { create: data.roleIds.map((roleId) => ({ roleId })) },
      },
      select: { id: true, name: true, email: true, active: true },
    });
  }
  async updateUser(
    id: string,
    data: {
      name?: string;
      email?: string;
      password?: string;
      active?: boolean;
      roleIds?: string[];
    },
  ) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Usuário não encontrado.');
    return this.prisma.$transaction(async (tx) => {
      if (data.roleIds) {
        await tx.userRole.deleteMany({ where: { userId: id } });
        await tx.userRole.createMany({
          data: data.roleIds.map((roleId) => ({ userId: id, roleId })),
        });
      }
      return tx.user.update({
        where: { id },
        data: {
          name: data.name,
          email: data.email?.toLowerCase(),
          active: data.active,
          ...(data.password
            ? { passwordHash: await this.auth.hashPassword(data.password) }
            : {}),
        },
        select: { id: true, name: true, email: true, active: true },
      });
    });
  }
  roles() {
    return this.prisma.role.findMany({
      include: {
        permissions: { include: { permission: true } },
        _count: { select: { users: true } },
      },
      orderBy: { name: 'asc' },
    });
  }
  permissions() {
    return this.prisma.permission.findMany({
      orderBy: [{ resource: 'asc' }, { action: 'asc' }],
    });
  }
  createRole(data: {
    name: string;
    description?: string;
    permissionIds: string[];
  }) {
    return this.prisma.role.create({
      data: {
        name: data.name,
        description: data.description,
        permissions: {
          create: data.permissionIds.map((permissionId) => ({ permissionId })),
        },
      },
    });
  }
  async updateRole(
    id: string,
    data: { name?: string; description?: string; permissionIds?: string[] },
  ) {
    const role = await this.prisma.role.findUnique({ where: { id } });
    if (!role) throw new NotFoundException('Perfil não encontrado.');
    return this.prisma.$transaction(async (tx) => {
      if (data.permissionIds) {
        await tx.rolePermission.deleteMany({ where: { roleId: id } });
        await tx.rolePermission.createMany({
          data: data.permissionIds.map((permissionId) => ({
            roleId: id,
            permissionId,
          })),
        });
      }
      return tx.role.update({
        where: { id },
        data: { name: data.name, description: data.description },
      });
    });
  }
  async deleteRole(id: string) {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: { _count: { select: { users: true } } },
    });
    if (!role) throw new NotFoundException('Perfil não encontrado.');
    if (role.system || role._count.users)
      throw new BadRequestException(
        'Perfis do sistema ou em uso não podem ser excluídos.',
      );
    return this.prisma.role.delete({ where: { id } });
  }
  async audit(page = 1, search?: string) {
    const where = search
      ? {
          OR: [
            { entity: { contains: search, mode: 'insensitive' as const } },
            { action: { contains: search, mode: 'insensitive' as const } },
          ],
        }
      : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        include: { user: { select: { name: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * 20,
        take: 20,
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { items, total, page, pageSize: 20 };
  }
  settings() {
    return this.prisma.setting.findMany({ orderBy: { key: 'asc' } });
  }
  saveSetting(key: string, value: unknown) {
    return this.prisma.setting.upsert({
      where: { key },
      update: { value: value as never },
      create: { key, value: value as never },
    });
  }
  productSkuFamilies() {
    return this.prisma.productSkuFamily.findMany({
      include: {
        products: {
          select: { id: true, sku: true, skuSequence: true, description: true },
          orderBy: [{ skuSequence: 'asc' }, { createdAt: 'asc' }],
        },
        _count: { select: { products: true } },
      },
      orderBy: { name: 'asc' },
    });
  }
  async updateProductSkuFamily(
    id: string,
    data: { name?: string; active?: boolean },
    userId?: string,
  ) {
    const current = await this.prisma.productSkuFamily.findUnique({
      where: { id },
    });
    if (!current) throw new NotFoundException('Família de SKU não encontrada.');
    const updated = await this.prisma.productSkuFamily.update({
      where: { id },
      data,
    });
    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'UPDATE_SKU_FAMILY',
        entity: 'ProductSkuFamily',
        entityId: id,
        oldValue: { name: current.name, active: current.active },
        newValue: data,
      },
    });
    return updated;
  }
  async resyncProductSkuFamily(
    id: string,
    requestedPrefix: string,
    userId?: string,
  ) {
    const prefix = requestedPrefix.trim().toUpperCase();
    const family = await this.prisma.productSkuFamily.findUnique({
      where: { id },
      include: {
        products: { orderBy: [{ skuSequence: 'asc' }, { createdAt: 'asc' }] },
      },
    });
    if (!family) throw new NotFoundException('Família de SKU não encontrada.');
    if (family.prefix === prefix)
      throw new BadRequestException('Informe um prefixo diferente do atual.');
    const prefixOwner = await this.prisma.productSkuFamily.findUnique({
      where: { prefix },
    });
    if (prefixOwner && prefixOwner.id !== id)
      throw new BadRequestException(
        'Este prefixo já pertence a outra família.',
      );

    const used = new Set<number>();
    let highest = 0;
    const changes = family.products.map((product) => {
      let sequence = product.skuSequence ?? 0;
      if (sequence <= 0 || used.has(sequence)) {
        do sequence = ++highest;
        while (used.has(sequence));
      }
      used.add(sequence);
      highest = Math.max(highest, sequence);
      return {
        id: product.id,
        previousSku: product.sku,
        sequence,
        sku: `${prefix}-${String(sequence).padStart(3, '0')}`,
      };
    });
    const collisions = await this.prisma.product.findMany({
      where: {
        sku: { in: changes.map((change) => change.sku) },
        id: { notIn: changes.map((change) => change.id) },
      },
      select: { sku: true },
    });
    if (collisions.length)
      throw new BadRequestException(
        `A ressincronização colidiria com: ${collisions.map((item) => item.sku).join(', ')}.`,
      );

    await this.prisma.$transaction(
      async (tx) => {
        for (const change of changes)
          await tx.product.update({
            where: { id: change.id },
            data: { sku: `SYNC-${change.id}`, skuSequence: change.sequence },
          });
        await tx.productSkuFamily.update({
          where: { id },
          data: { prefix, nextSequence: highest + 1 },
        });
        for (const change of changes) {
          await tx.product.update({
            where: { id: change.id },
            data: { sku: change.sku },
          });
          await tx.auditLog.create({
            data: {
              userId,
              action: 'RESYNC_SKU',
              entity: 'Product',
              entityId: change.id,
              oldValue: { sku: change.previousSku },
              newValue: { sku: change.sku, sequence: change.sequence },
            },
          });
        }
        await tx.auditLog.create({
          data: {
            userId,
            action: 'RESYNC_SKU_FAMILY',
            entity: 'ProductSkuFamily',
            entityId: id,
            oldValue: { prefix: family.prefix },
            newValue: { prefix, affectedProducts: changes.length },
          },
        });
      },
      { timeout: 30000 },
    );
    return { prefix, updated: changes.length, changes };
  }
  capacities() {
    return this.prisma.productionCapacity.findMany({
      orderBy: [{ date: 'asc' }, { category: 'asc' }],
    });
  }
  async capacityConfig() {
    const [plan, exceptions, legacy] = await this.prisma.$transaction([
      this.prisma.productionCapacityPlan.findUnique({
        where: { id: 'global' },
      }),
      this.prisma.productionCapacityException.findMany({
        orderBy: { date: 'desc' },
      }),
      this.prisma.productionCapacity.findMany({ orderBy: { date: 'desc' } }),
    ]);
    return {
      plan: plan ? { ...plan, capacity: Number(plan.capacity) } : null,
      exceptions: exceptions.map((row) => ({
        ...row,
        capacity: Number(row.capacity),
      })),
      legacy: legacy.map((row) => ({ ...row, capacity: Number(row.capacity) })),
    };
  }
  saveDailyCapacity(
    data: { capacity: number; unit: string; workingDays: number[] },
    userId: string,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const oldValue = await tx.productionCapacityPlan.findUnique({
          where: { id: 'global' },
        });
        if (
          oldValue &&
          oldValue.unit !== data.unit &&
          (await tx.productionCapacityException.count())
        ) {
          throw new BadRequestException(
            'Remova as exceções antes de mudar a unidade. Não é possível converter quantidades automaticamente.',
          );
        }
        const plan = await tx.productionCapacityPlan.upsert({
          where: { id: 'global' },
          update: data,
          create: { id: 'global', ...data },
        });
        await tx.auditLog.create({
          data: {
            userId,
            action: 'SET_DAILY_CAPACITY',
            entity: 'ProductionCapacityPlan',
            entityId: 'global',
            oldValue: oldValue
              ? {
                  capacity: Number(oldValue.capacity),
                  unit: oldValue.unit,
                  workingDays: oldValue.workingDays,
                }
              : undefined,
            newValue: data,
          },
        });
        return { ...plan, capacity: Number(plan.capacity) };
      },
      { isolationLevel: 'Serializable' },
    );
  }
  saveCapacityException(
    data: { date: string; capacity: number; note?: string },
    userId: string,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        if (
          !(await tx.productionCapacityPlan.findUnique({
            where: { id: 'global' },
          }))
        ) {
          throw new BadRequestException(
            'Defina a capacidade diária padrão antes de cadastrar uma exceção.',
          );
        }
        const date = new Date(`${data.date}T00:00:00.000Z`);
        const oldValue = await tx.productionCapacityException.findUnique({
          where: { date },
        });
        const exception = await tx.productionCapacityException.upsert({
          where: { date },
          update: { capacity: data.capacity, note: data.note ?? null },
          create: { date, capacity: data.capacity, note: data.note },
        });
        await tx.auditLog.create({
          data: {
            userId,
            action: 'SET_CAPACITY_EXCEPTION',
            entity: 'ProductionCapacityException',
            entityId: exception.id,
            oldValue: oldValue
              ? {
                  date: data.date,
                  capacity: Number(oldValue.capacity),
                  note: oldValue.note,
                }
              : undefined,
            newValue: data,
          },
        });
        return { ...exception, capacity: Number(exception.capacity) };
      },
      { isolationLevel: 'Serializable' },
    );
  }
  removeCapacityException(id: string, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const oldValue = await tx.productionCapacityException.findUnique({
        where: { id },
      });
      if (!oldValue) throw new NotFoundException('Exceção não encontrada.');
      await tx.productionCapacityException.delete({ where: { id } });
      await tx.auditLog.create({
        data: {
          userId,
          action: 'REMOVE_CAPACITY_EXCEPTION',
          entity: 'ProductionCapacityException',
          entityId: id,
          oldValue: {
            date: oldValue.date.toISOString().slice(0, 10),
            capacity: Number(oldValue.capacity),
            note: oldValue.note,
          },
        },
      });
      return { removed: true };
    });
  }
  saveCapacity(data: {
    category: 'CURTAIN' | 'BLIND' | 'HARDWARE';
    date: string;
    capacity: number;
    unit: string;
  }) {
    const date = z.coerce.date().parse(data.date);
    return this.prisma.productionCapacity.upsert({
      where: { category_date: { category: data.category, date } },
      update: { capacity: data.capacity, unit: data.unit },
      create: { ...data, date },
    });
  }
}
