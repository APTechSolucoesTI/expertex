import {
  BadRequestException,
  ConflictException,
  INestApplication,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { orderEditSchema, type OrderEditInput } from '@expertex/shared';
import request from 'supertest';
import type { App } from 'supertest/types';
import type { Request, Response, NextFunction } from 'express';
import { PermissionsGuard } from '../auth/permissions.guard';
import type { AuthRequest } from '../auth/auth.types';
import type { PrismaService } from '../prisma/prisma.service';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

const ids = {
  order: '10000000-0000-4000-8000-000000000001',
  item: '10000000-0000-4000-8000-000000000002',
  customer: '10000000-0000-4000-8000-000000000003',
  product: '10000000-0000-4000-8000-000000000004',
  material: '10000000-0000-4000-8000-000000000005',
  other: '10000000-0000-4000-8000-000000000006',
  user: '10000000-0000-4000-8000-000000000007',
};
const version = new Date('2026-10-21T12:00:00.000Z');
function payload(): OrderEditInput {
  return {
    number: 'OP-20',
    customerId: ids.customer,
    releaseDate: '2026-10-21',
    dueDate: '2026-10-30',
    notes: 'Atualizada',
    expectedUpdatedAt: version.toISOString(),
    items: [
      {
        id: ids.item,
        productId: ids.product,
        quantity: 12,
        dueDate: '2026-10-30',
        notes: 'Corte',
        materials: [{ materialId: ids.material, quantity: 8, unit: 'M' }],
      },
    ],
  };
}

function fixture() {
  const current = {
    id: ids.order,
    number: 'OP-19',
    customerId: ids.customer,
    releaseDate: new Date('2026-10-21T00:00:00Z'),
    dueDate: new Date('2026-10-28T00:00:00Z'),
    notes: null as string | null,
    archivedAt: null as Date | null,
    updatedAt: version,
    items: [
      {
        id: ids.item,
        productId: ids.product,
        quantity: new Prisma.Decimal(10),
        billedQuantity: new Prisma.Decimal(0),
        unitValue: new Prisma.Decimal(80),
        status: 'IN_PRODUCTION',
        outsourced: false,
        outsourcing: null as { thirdPartyId: string; supplier: string } | null,
        dueDate: new Date('2026-10-28T00:00:00Z'),
        notes: null,
        materials: [
          {
            materialId: ids.material,
            quantity: new Prisma.Decimal(4),
            unit: 'M',
          },
        ],
      },
    ],
  };
  const tx = {
    order: {
      findUnique: jest.fn(() => Promise.resolve(current)),
      update: jest.fn(() =>
        Promise.resolve({ id: ids.order, updatedAt: new Date() }),
      ),
    },
    orderItem: { update: jest.fn(() => Promise.resolve({ id: ids.item })) },
    customer: {
      findFirst: jest.fn((): Promise<{ id: string } | null> =>
        Promise.resolve({
          id: ids.customer,
        }),
      ),
    },
    product: {
      findMany: jest.fn(() =>
        Promise.resolve([
          { id: ids.product, active: true },
          { id: ids.other, active: true },
        ]),
      ),
    },
    material: {
      findMany: jest.fn(() =>
        Promise.resolve([{ id: ids.material, active: true }]),
      ),
    },
    auditLog: { create: jest.fn(() => Promise.resolve({ id: 'audit' })) },
    thirdParty: {
      findUnique: jest.fn(() =>
        Promise.resolve({ id: ids.other, name: 'Parceiro novo', active: true }),
      ),
    },
    outsourcing: {
      upsert: jest.fn(() => Promise.resolve({ id: 'outsourcing' })),
    },
  };
  const prisma = {
    $transaction: jest.fn(
      async (run: (client: typeof tx) => Promise<unknown>) => run(tx),
    ),
  };
  return {
    current,
    tx,
    prisma,
    service: new OrdersService(prisma as unknown as PrismaService),
  };
}

describe('edição operacional de ordens', () => {
  it('atualiza dados e materiais sem escrever valores, etapas ou apagar itens', async () => {
    const { service, tx } = fixture();
    await expect(
      service.update(ids.order, payload(), ids.user),
    ).resolves.toMatchObject({ id: ids.order });
    const orderCall = tx.order.update.mock.calls[0] as unknown as [
      { data: { number: string; updatedById: string } },
    ];
    expect(orderCall[0].data.number).toBe('OP-20');
    expect(orderCall[0].data.updatedById).toBe(ids.user);
    expect(tx.orderItem.update).toHaveBeenCalledWith({
      where: { id: ids.item },
      data: {
        productId: ids.product,
        quantity: 12,
        dueDate: new Date('2026-10-30T00:00:00Z'),
        notes: 'Corte',
        materials: { deleteMany: {}, create: payload().items[0].materials },
      },
    });
    const auditCall = tx.auditLog.create.mock.calls[0] as unknown as [
      {
        data: {
          action: string;
          entityId: string;
          userId: string;
          oldValue: { number: string };
          newValue: { number: string };
        };
      },
    ];
    expect(auditCall[0].data).toMatchObject({
      action: 'UPDATE',
      entityId: ids.order,
      userId: ids.user,
      oldValue: { number: 'OP-19' },
      newValue: { number: 'OP-20' },
    });
  });
  it('recusa edição desatualizada antes de escrever', async () => {
    const { service, tx } = fixture();
    const data = payload();
    data.expectedUpdatedAt = '2026-10-20T00:00:00.000Z';
    await expect(
      service.update(ids.order, data, ids.user),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.order.update).not.toHaveBeenCalled();
  });
  it('não edita uma OP arquivada', async () => {
    const { service, current, tx } = fixture();
    current.archivedAt = new Date();
    await expect(
      service.update(ids.order, payload(), ids.user),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.order.update).not.toHaveBeenCalled();
  });
  it('não aceita um item de outra OP nem remoção de itens históricos', async () => {
    const { service, tx } = fixture();
    const data = payload();
    data.items[0].id = ids.other;
    await expect(
      service.update(ids.order, data, ids.user),
    ).rejects.toBeInstanceOf(BadRequestException);
    data.items = [];
    await expect(
      service.update(ids.order, data, ids.user),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.orderItem.update).not.toHaveBeenCalled();
  });
  it('não reduz quantidade abaixo da faturada e não troca um produto já faturado', async () => {
    const { service, current, tx } = fixture();
    current.items[0].billedQuantity = new Prisma.Decimal(8);
    const data = payload();
    data.items[0].quantity = 7;
    await expect(service.update(ids.order, data, ids.user)).rejects.toThrow(
      'A quantidade não pode ser menor que a já faturada.',
    );
    data.items[0].quantity = 12;
    data.items[0].productId = ids.other;
    await expect(service.update(ids.order, data, ids.user)).rejects.toThrow(
      'Não é possível trocar o produto de um item já faturado.',
    );
    expect(tx.order.update).not.toHaveBeenCalled();
  });
  it('recusa cliente novo inativo, mas mantém cadastros históricos inativos já associados', async () => {
    const { service, tx } = fixture();
    const data = payload();
    data.customerId = ids.other;
    tx.customer.findFirst.mockResolvedValue(null);
    await expect(service.update(ids.order, data, ids.user)).rejects.toThrow(
      'Selecione um cliente ativo.',
    );
    data.customerId = ids.customer;
    tx.product.findMany.mockResolvedValue([{ id: ids.product, active: false }]);
    tx.material.findMany.mockResolvedValue([
      { id: ids.material, active: false },
    ]);
    await expect(
      service.update(ids.order, data, ids.user),
    ).resolves.toMatchObject({ id: ids.order });
  });
  it('valida datas, quantidades, duplicação de materiais e rejeita dados financeiros/etapas', () => {
    const data = payload();
    expect(orderEditSchema.safeParse(data).success).toBe(true);
    expect(
      orderEditSchema.safeParse({ ...data, dueDate: '2026-10-20' }).success,
    ).toBe(false);
    expect(orderEditSchema.safeParse({ ...data, unitValue: 500 }).success).toBe(
      false,
    );
    expect(
      orderEditSchema.safeParse({
        ...data,
        items: [{ ...data.items[0], status: 'COMPLETED' }],
      }).success,
    ).toBe(false);
    expect(
      orderEditSchema.safeParse({
        ...data,
        items: [{ ...data.items[0], quantity: 0 }],
      }).success,
    ).toBe(false);
    expect(
      orderEditSchema.safeParse({
        ...data,
        items: [
          {
            ...data.items[0],
            materials: [...data.items[0].materials, ...data.items[0].materials],
          },
        ],
      }).success,
    ).toBe(false);
  });
  it('troca o terceiro sem reescrever envio, recebimento, etapas ou faturamento', async () => {
    const { service, current, tx } = fixture();
    current.items[0].outsourced = true;
    current.items[0].outsourcing = {
      thirdPartyId: ids.customer,
      supplier: 'Parceiro anterior',
    };
    const data = { ...payload(), thirdPartyId: ids.other };
    await service.update(ids.order, data, ids.user);
    expect(tx.outsourcing.upsert).toHaveBeenCalledWith({
      where: { orderItemId: ids.item },
      update: { thirdPartyId: ids.other, supplier: 'Parceiro novo' },
      create: {
        orderItemId: ids.item,
        thirdPartyId: ids.other,
        supplier: 'Parceiro novo',
      },
    });
  });
  it('recusa trocar para terceiro inativo ou atribuir terceiro a uma OP própria', async () => {
    const { service, current, tx } = fixture();
    const data = { ...payload(), thirdPartyId: ids.other };
    await expect(
      service.update(ids.order, data, ids.user),
    ).rejects.toBeInstanceOf(BadRequestException);
    current.items[0].outsourced = true;
    tx.thirdParty.findUnique.mockResolvedValue({
      id: ids.other,
      name: 'Parceiro',
      active: false,
    });
    await expect(
      service.update(ids.order, data, ids.user),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.outsourcing.upsert).not.toHaveBeenCalled();
  });
});

describe('permissão HTTP para editar ordens', () => {
  let app: INestApplication<App>;
  let permissions: string[];
  const update = jest.fn(() => Promise.resolve({ id: ids.order }));
  const setMaterialHold = jest.fn(() => Promise.resolve({ id: ids.order }));
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [OrdersController],
      providers: [
        { provide: OrdersService, useValue: { update, setMaterialHold } },
      ],
    }).compile();
    app = module.createNestApplication();
    app.use((req: Request, _res: Response, next: NextFunction) => {
      (req as AuthRequest).user = {
        id: ids.user,
        email: 'test@local',
        name: 'Teste',
        roles: [],
        permissions,
      };
      next();
    });
    app.useGlobalGuards(new PermissionsGuard(app.get(Reflector)));
    await app.init();
  });
  beforeEach(() => {
    permissions = ['orders:view'];
    update.mockClear();
  });
  afterAll(async () => {
    await app.close();
  });
  it('bloqueia PATCH direto quando o perfil não possui orders:edit', async () => {
    await request(app.getHttpServer())
      .patch(`/orders/${ids.order}`)
      .send(payload())
      .expect(403);
    expect(update).not.toHaveBeenCalled();
  });
  it('exige permissão de produção para registrar falta de material', async () => {
    await request(app.getHttpServer())
      .patch(`/orders/${ids.order}/material-hold`)
      .send({ reason: 'Falta tecido' })
      .expect(403);
    permissions = ['orders:change_production'];
    await request(app.getHttpServer())
      .patch(`/orders/${ids.order}/material-hold`)
      .send({ reason: 'Falta tecido' })
      .expect(200);
    expect(setMaterialHold).toHaveBeenCalledWith(
      ids.order,
      'Falta tecido',
      ids.user,
    );
    await request(app.getHttpServer())
      .patch(`/orders/${ids.order}/material-hold`)
      .send({ reason: '  ' })
      .expect(400);
  });
  it('permite edição sem exigir permissão de financeiro ou alteração de etapas', async () => {
    permissions = ['pcp:view', 'orders:edit'];
    await request(app.getHttpServer())
      .patch(`/orders/${ids.order}`)
      .send(payload())
      .expect(200);
    expect(update).toHaveBeenCalledWith(ids.order, payload(), ids.user);
  });
  it('bloqueia edição pela produção sem acesso ao PCP, mesmo com orders:edit', async () => {
    permissions = ['orders:view', 'orders:edit'];
    await request(app.getHttpServer())
      .patch(`/orders/${ids.order}`)
      .send(payload())
      .expect(403);
    expect(update).not.toHaveBeenCalled();
  });
  it('retorna validação quando um cliente tenta enviar valor financeiro', async () => {
    permissions = ['pcp:view', 'orders:edit'];
    await request(app.getHttpServer())
      .patch(`/orders/${ids.order}`)
      .send({ ...payload(), items: [{ ...payload().items[0], unitValue: 10 }] })
      .expect(400);
    expect(update).not.toHaveBeenCalled();
  });
});
