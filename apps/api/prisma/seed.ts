import {
  PrismaClient,
  OperationalStatus,
  ProductCategory,
  MaterialType,
} from '@prisma/client';
import { hash } from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { permissionActions, permissionResources } from '@expertex/shared';

const prisma = new PrismaClient();
const roleRules: Record<string, string[]> = {
  Administrador: ['*'],
  PCP: [
    'dashboard:view',
    'pcp:view',
    'orders:view',
    'orders:create',
    'orders:edit',
    'orders:change_production',
    'orders:bill',
    'orders:export',
    'customers:view',
    'third_parties:view',
    'products:view',
    'materials:view',
    'reports:view',
    'reports:export',
  ],
  Produção: [
    'orders:view',
    'orders:create',
    'orders:export',
    'customers:view',
    'third_parties:view',
    'products:view',
    'materials:view',
  ],
  Financeiro: [
    'dashboard:view',
    'pcp:view',
    'orders:view',
    'orders:edit',
    'orders:bill',
    'orders:export',
    'customers:view',
    'third_parties:view',
    'products:view',
    'reports:view',
    'reports:export',
  ],
  'Gestão / Consulta': [
    'dashboard:view',
    'pcp:view',
    'orders:view',
    'orders:export',
    'customers:view',
    'third_parties:view',
    'products:view',
    'materials:view',
    'reports:view',
    'reports:export',
  ],
  'Cadastro / Comercial': [
    'dashboard:view',
    'pcp:view',
    'orders:view',
    'orders:create',
    'orders:edit',
    'orders:export',
    'customers:view',
    'customers:create',
    'customers:edit',
    'third_parties:view',
    'third_parties:create',
    'third_parties:edit',
    'products:view',
    'products:create',
    'products:edit',
    'materials:view',
  ],
};

async function main() {
  const permissionIds = new Map<string, string>();
  for (const resource of permissionResources)
    for (const action of permissionActions) {
      const key = `${resource}:${action}`;
      const permission = await prisma.permission.upsert({
        where: { key },
        update: {},
        create: {
          key,
          resource,
          action,
          description: `${action} em ${resource}`,
        },
      });
      permissionIds.set(key, permission.id);
    }
  const roles = new Map<string, string>();
  for (const [name, rules] of Object.entries(roleRules)) {
    const keys = rules[0] === '*' ? [...permissionIds.keys()] : rules;
    const role = await prisma.role.upsert({
      where: { name },
      update: { system: true },
      create: { name, description: `Perfil padrão ${name}`, system: true },
    });
    roles.set(name, role.id);
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: keys.map((key) => ({
        roleId: role.id,
        permissionId: permissionIds.get(key)!,
      })),
    });
  }
  const generated = randomBytes(12).toString('base64url');
  const password =
    process.env.ADMIN_PASSWORD &&
    process.env.ADMIN_PASSWORD !== 'change-this-initial-password'
      ? process.env.ADMIN_PASSWORD
      : generated;
  const email = (
    process.env.ADMIN_EMAIL ?? 'admin@expertex.local'
  ).toLowerCase();
  const admin = await prisma.user.upsert({
    where: { email },
    update: { active: true },
    create: {
      name: process.env.ADMIN_NAME ?? 'Administrador Expertex',
      email,
      passwordHash: await hash(password, 12),
      roles: { create: { roleId: roles.get('Administrador')! } },
    },
  });
  await prisma.userRole.upsert({
    where: {
      userId_roleId: { userId: admin.id, roleId: roles.get('Administrador')! },
    },
    update: {},
    create: { userId: admin.id, roleId: roles.get('Administrador')! },
  });
  const customers = await Promise.all(
    ['Vanessa Cortinas', 'Fernanda Aparecida', 'AC Papéis de Parede'].map(
      (name, index) =>
        prisma.customer.upsert({
          where: {
            source_externalId: {
              source: 'seed',
              externalId: `customer-${index + 1}`,
            },
          },
          update: {},
          create: {
            name,
            source: 'seed',
            externalId: `customer-${index + 1}`,
          },
        }),
    ),
  );
  const skuFamilies = new Map<ProductCategory, string>();
  for (const family of [
    {
      id: '10000000-0000-4000-8000-000000000001',
      category: ProductCategory.CURTAIN,
      name: 'Cortinas',
      prefix: 'COR',
    },
    {
      id: '10000000-0000-4000-8000-000000000002',
      category: ProductCategory.BLIND,
      name: 'Persianas',
      prefix: 'PER',
    },
    {
      id: '10000000-0000-4000-8000-000000000003',
      category: ProductCategory.HARDWARE,
      name: 'Ferragens',
      prefix: 'FER',
    },
  ]) {
    const saved = await prisma.productSkuFamily.upsert({
      where: { category: family.category },
      update: {},
      create: family,
    });
    skuFamilies.set(family.category, saved.id);
  }
  const products = await Promise.all(
    [
      {
        sku: 'CRT-001',
        description: 'Fita fácil 11 × 11 — forro costurado junto',
        category: ProductCategory.CURTAIN,
        unit: 'UN',
      },
      {
        sku: 'PER-001',
        description: 'Persiana rolô sob medida',
        category: ProductCategory.BLIND,
        unit: 'UN',
      },
      {
        sku: 'FER-001',
        description: 'Trilho suíço branco',
        category: ProductCategory.HARDWARE,
        unit: 'M',
      },
    ].map((item, index) =>
      prisma.product.upsert({
        where: {
          source_externalId: {
            source: 'seed',
            externalId: `product-${index + 1}`,
          },
        },
        update: {},
        create: {
          ...item,
          skuFamilyId: skuFamilies.get(item.category),
          skuSequence: 1,
          source: 'seed',
          externalId: `product-${index + 1}`,
        },
      }),
    ),
  );
  for (const familyId of skuFamilies.values()) {
    const aggregate = await prisma.product.aggregate({
      where: { skuFamilyId: familyId },
      _max: { skuSequence: true },
    });
    const nextSequence = (aggregate._max.skuSequence ?? 0) + 1;
    await prisma.productSkuFamily.updateMany({
      where: { id: familyId, nextSequence: { lt: nextSequence } },
      data: { nextSequence },
    });
  }
  await Promise.all(
    [
      {
        code: 'TEC-001',
        description: 'Linho bege',
        type: MaterialType.FABRIC,
        unit: 'M',
      },
      {
        code: 'TEC-082',
        description: 'Blackout branco',
        type: MaterialType.FABRIC,
        unit: 'M',
      },
      {
        code: 'TRI-010',
        description: 'Trilho suíço',
        type: MaterialType.RAIL,
        unit: 'M',
      },
    ].map((item, index) =>
      prisma.material.upsert({
        where: {
          source_externalId: {
            source: 'seed',
            externalId: `material-${index + 1}`,
          },
        },
        update: {},
        create: {
          ...item,
          source: 'seed',
          externalId: `material-${index + 1}`,
        },
      }),
    ),
  );
  const now = new Date();
  const due = new Date(now);
  due.setDate(now.getDate() + 4);
  for (let index = 0; index < 3; index++) {
    const externalId = `order-${index + 1}`;
    await prisma.order.upsert({
      where: { source_externalId: { source: 'seed', externalId } },
      update: {},
      create: {
        number: String(8321 + index),
        customerId: customers[index].id,
        releaseDate: now,
        dueDate: due,
        source: 'seed',
        externalId,
        createdById: admin.id,
        updatedById: admin.id,
        items: {
          create: {
            productId: products[index].id,
            quantity: index === 0 ? 3 : index + 1,
            unitValue: 689.9 + index * 230,
            dueDate: due,
            status:
              index === 0
                ? OperationalStatus.IN_PRODUCTION
                : OperationalStatus.RELEASED,
            productionStart: index === 0 ? now : null,
          },
        },
      },
    });
  }
  console.log(
    `Seed concluído. Administrador: ${email}${password === generated ? ` | senha temporária: ${generated}` : ''}`,
  );
}
main().finally(() => prisma.$disconnect());
