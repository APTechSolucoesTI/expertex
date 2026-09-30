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
  capacities() {
    return this.prisma.productionCapacity.findMany({
      orderBy: [{ date: 'asc' }, { category: 'asc' }],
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
