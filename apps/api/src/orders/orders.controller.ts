import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { OperationalStatus, ProductCategory } from '@prisma/client';
import {
  listQuerySchema,
  orderSchema,
  orderEditSchema,
  type OrderEditInput,
  operationalStatuses,
  productCategories,
  type ListQuery,
} from '@expertex/shared';
import { z } from 'zod';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';
import { RequirePermissions } from '../auth/permissions.decorator';
import { ZodPipe } from '../common/zod.pipe';
import { OrdersService } from './orders.service';

const statusSchema = z.object({
  status: z.enum(operationalStatuses),
  note: z.string().trim().max(1000).optional(),
  thirdPartyId: z.string().uuid().optional(),
});
const billingSchema = z.object({
  quantity: z.coerce.number().positive(),
  amount: z.coerce.number().nonnegative().optional(),
  note: z.string().trim().max(1000).optional(),
});
const financialSchema = z.object({
  unitValue: z.coerce.number().nonnegative(),
});

@Controller('orders')
export class OrdersController {
  constructor(private readonly service: OrdersService) {}
  @Get() @RequirePermissions('orders:view') list(
    @Query(new ZodPipe(listQuerySchema)) query: ListQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.list(query, user.permissions.includes('orders:bill'));
  }
  @Get(':id') @RequirePermissions('orders:view') detail(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.detail(id, user.permissions.includes('orders:bill'));
  }
  @Get('edit-options/:resource')
  @RequirePermissions('pcp:view', 'orders:edit')
  editOptions(
    @Param(
      'resource',
      new ZodPipe(z.enum(['customers', 'products', 'materials'])),
    )
    resource: 'customers' | 'products' | 'materials',
    @Query(new ZodPipe(listQuerySchema)) query: ListQuery,
  ) {
    return this.service.editOptions(resource, query);
  }
  @Post() @RequirePermissions('orders:create') create(
    @Body(new ZodPipe(orderSchema))
    body: Parameters<OrdersService['create']>[0],
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.create(
      body,
      user.id,
      user.permissions.includes('orders:bill'),
    );
  }
  @Patch('items/:id/status')
  @RequirePermissions('orders:change_production')
  changeStatus(
    @Param('id') id: string,
    @Body(new ZodPipe(statusSchema))
    body: { status: OperationalStatus; note?: string; thirdPartyId?: string },
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.changeStatus(
      id,
      body.status,
      body.note,
      user.id,
      user.permissions.includes('orders:edit'),
      body.thirdPartyId,
    );
  }
  @Patch(':id')
  @RequirePermissions('pcp:view', 'orders:edit')
  update(
    @Param('id', new ZodPipe(z.string().uuid())) id: string,
    @Body(new ZodPipe(orderEditSchema)) body: OrderEditInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.update(id, body, user.id);
  }
  @Patch(':id/status')
  @RequirePermissions('orders:change_production')
  changeOrderStatus(
    @Param('id') id: string,
    @Body(
      new ZodPipe(
        z.object({
          status: z.enum(['RELEASED', 'IN_PRODUCTION', 'COMPLETED']),
          category: z.enum(productCategories).optional(),
        }),
      ),
    )
    body: {
      status: 'RELEASED' | 'IN_PRODUCTION' | 'COMPLETED';
      category?: ProductCategory;
    },
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.changeOrderStatus(
      id,
      body.status,
      user.id,
      body.category,
    );
  }
  @Patch(':id/material-hold')
  @RequirePermissions('orders:change_production')
  materialHold(
    @Param('id', new ZodPipe(z.string().uuid())) id: string,
    @Body(
      new ZodPipe(
        z
          .object({ reason: z.string().trim().min(1).max(2000).nullable() })
          .strict(),
      ),
    )
    body: { reason: string | null },
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.setMaterialHold(id, body.reason, user.id);
  }
  @Patch('items/:id/financial')
  @RequirePermissions('orders:bill')
  updateFinancial(
    @Param('id') id: string,
    @Body(new ZodPipe(financialSchema)) body: { unitValue: number },
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.updateFinancial(id, body.unitValue, user.id);
  }
  @Post('items/:id/billing') @RequirePermissions('orders:bill') bill(
    @Param('id') id: string,
    @Body(new ZodPipe(billingSchema))
    body: { quantity: number; amount?: number; note?: string },
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.bill(
      id,
      body.quantity,
      body.amount,
      body.note,
      user.id,
    );
  }
  @Delete(':id') @RequirePermissions('orders:archive') archive(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.archive(id, user.id);
  }
  @Post(':id/cancel') @RequirePermissions('orders:edit') cancel(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.cancel(id, user.id);
  }
  @Post(':id/outsource')
  @RequirePermissions('orders:change_production')
  outsource(
    @Param('id') id: string,
    @Body(new ZodPipe(z.object({ thirdPartyId: z.string().uuid() })))
    body: { thirdPartyId: string },
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.outsource(id, body.thirdPartyId, user.id);
  }
  @Post(':id/transfer-to-production')
  @RequirePermissions('pcp:view', 'orders:change_production')
  transferToProduction(
    @Param('id', new ZodPipe(z.string().uuid())) id: string,
    @Body(
      new ZodPipe(
        z.object({
          status: z.enum(['RELEASED', 'IN_PRODUCTION', 'COMPLETED']),
        }),
      ),
    )
    body: { status: 'RELEASED' | 'IN_PRODUCTION' | 'COMPLETED' },
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.transferToProduction(id, body.status, user.id);
  }
  @Post(':id/outsourcing-stage')
  @RequirePermissions('orders:change_production')
  changeOutsourcingStage(
    @Param('id') id: string,
    @Body(
      new ZodPipe(
        z.object({
          stage: z.enum(['CUTTING', 'SENT']),
          category: z.enum(productCategories).optional(),
        }),
      ),
    )
    body: { stage: 'CUTTING' | 'SENT'; category?: ProductCategory },
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.changeOutsourcingStage(
      id,
      body.stage,
      user.id,
      body.category,
    );
  }
  @Post(':id/receive') @RequirePermissions('orders:change_production') receive(
    @Param('id') id: string,
    @Query('category', new ZodPipe(z.enum(productCategories).optional()))
    category: ProductCategory | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.receive(id, user.id, category);
  }
}
