import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from './orders.service';

function fixture(outsourced = true) {
  const date = new Date('2026-11-01T12:00:00Z');
  const item = {
    id: 'item',
    status: 'OUTSOURCED',
    outsourced,
    updatedAt: date,
    productionStart: null,
    productionEnd: null,
    outsourcing: {
      id: 'outsourcing',
      supplier: 'Terceiro',
      sentAt: date,
      expectedReturn: null,
      returnedAt: null,
    },
  };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([{ material_hold_reason: null }]),
    order: {
      findFirst: jest.fn().mockResolvedValue({ items: [item] }),
      update: jest.fn(),
    },
    orderItem: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    productionEvent: { create: jest.fn() },
    auditLog: { create: jest.fn() },
    outsourcing: { deleteMany: jest.fn() },
  };
  const prisma = {
    $transaction: (run: (client: typeof tx) => Promise<unknown>) => run(tx),
  };
  return {
    tx,
    date,
    service: new OrdersService(prisma as unknown as PrismaService),
  };
}

describe('transferência para produção própria', () => {
  it('preserva os itens e registra a terceirização anterior na auditoria', async () => {
    const { tx, service, date } = fixture();
    await expect(
      service.transferToProduction('order', 'COMPLETED', 'user'),
    ).resolves.toEqual({ id: 'order', stage: 'COMPLETED' });
    expect(tx.orderItem.updateMany).toHaveBeenCalledWith({
      where: { id: 'item', outsourced: true, updatedAt: date },
      data: {
        outsourced: false,
        status: 'COMPLETED',
        productionStart: expect.any(Date) as unknown,
        productionEnd: expect.any(Date) as unknown,
      },
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'TRANSFER_TO_PRODUCTION',
        oldValue: [
          expect.objectContaining({
            id: 'item',
            outsourcing: expect.objectContaining({
              supplier: 'Terceiro',
              sentAt: date.toISOString(),
            }) as unknown,
          }) as unknown,
        ],
      }) as unknown,
    });
    expect(tx.productionEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        orderItemId: 'item',
        previousStatus: 'OUTSOURCED',
        newStatus: 'COMPLETED',
      }) as unknown,
    });
    expect(tx.outsourcing.deleteMany).toHaveBeenCalledWith({
      where: { orderItemId: { in: ['item'] } },
    });
  });

  it('impede transferir novamente uma ordem própria', async () => {
    const { tx, service } = fixture(false);
    await expect(
      service.transferToProduction('order', 'RELEASED'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.orderItem.updateMany).not.toHaveBeenCalled();
  });
});
