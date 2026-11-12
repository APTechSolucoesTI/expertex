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
import {
  customerSchema,
  listQuerySchema,
  materialSchema,
  materialUpdateSchema,
  productSchema,
  thirdPartySchema,
  type ListQuery,
} from '@expertex/shared';
import { z } from 'zod';
import { ProductCategory, MaterialType, MaterialUsage } from '@prisma/client';
import { RequirePermissions } from '../auth/permissions.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';
import { ZodPipe } from '../common/zod.pipe';
import { CatalogsService } from './catalogs.service';

@Controller()
export class CatalogsController {
  constructor(private readonly service: CatalogsService) {}
  @Get('customers') @RequirePermissions('customers:view') customers(
    @Query(new ZodPipe(listQuerySchema)) query: ListQuery,
  ) {
    return this.service.customers(query);
  }
  @Get('customers/:id') @RequirePermissions('customers:view') customer(
    @Param('id') id: string,
  ) {
    return this.service.customer(id);
  }
  @Post('customers') @RequirePermissions('customers:create') createCustomer(
    @Body(new ZodPipe(customerSchema))
    body: {
      name: string;
      tradeName?: string;
      notes?: string;
      active: boolean;
    },
  ) {
    return this.service.createCustomer(body);
  }
  @Patch('customers/:id') @RequirePermissions('customers:edit') updateCustomer(
    @Param('id') id: string,
    @Body(new ZodPipe(customerSchema.partial()))
    body: Partial<{
      name: string;
      tradeName: string;
      notes: string;
      active: boolean;
    }>,
  ) {
    return this.service.updateCustomer(id, body);
  }
  @Delete('customers/:id')
  @RequirePermissions('customers:archive')
  archiveCustomer(@Param('id') id: string) {
    return this.service.archiveCustomer(id);
  }

  @Get('third-parties/options')
  @RequirePermissions('orders:view')
  thirdPartyOptions(
    @Query(
      new ZodPipe(
        z.object({
          search: z
            .string()
            .trim()
            .transform((value) => value.slice(0, 80))
            .optional(),
          page: z.coerce.number().int().positive().optional(),
        }),
      ),
    )
    query: {
      search?: string;
      page?: number;
    },
  ) {
    return this.service.thirdPartyOptions(query.search, query.page);
  }
  @Get('third-parties')
  @RequirePermissions('third_parties:view')
  thirdParties(@Query(new ZodPipe(listQuerySchema)) query: ListQuery) {
    return this.service.thirdParties(query);
  }
  @Post('third-parties')
  @RequirePermissions('third_parties:create')
  createThirdParty(
    @Body(new ZodPipe(thirdPartySchema)) body: z.infer<typeof thirdPartySchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.createThirdParty(body, user.id);
  }
  @Patch('third-parties/:id')
  @RequirePermissions('third_parties:edit')
  updateThirdParty(
    @Param('id') id: string,
    @Body(new ZodPipe(thirdPartySchema.partial()))
    body: Partial<z.infer<typeof thirdPartySchema>>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.updateThirdParty(id, body, user.id);
  }

  @Get('products') @RequirePermissions('products:view') products(
    @Query(new ZodPipe(listQuerySchema)) query: ListQuery,
  ) {
    return this.service.products(query);
  }
  @Get('products/:id') @RequirePermissions('products:view') product(
    @Param('id') id: string,
  ) {
    return this.service.product(id);
  }
  @Post('products') @RequirePermissions('products:create') createProduct(
    @Body(new ZodPipe(productSchema))
    body: {
      description: string;
      category: ProductCategory;
      unit: string;
      defaultLeadDays?: number;
      notes?: string;
      active: boolean;
    },
  ) {
    return this.service.createProduct(body);
  }
  @Patch('products/:id') @RequirePermissions('products:edit') updateProduct(
    @Param('id') id: string,
    @Body(new ZodPipe(productSchema.partial()))
    body: Partial<{
      description: string;
      category: ProductCategory;
      unit: string;
      defaultLeadDays: number;
      notes: string;
      active: boolean;
    }>,
  ) {
    return this.service.updateProduct(id, body);
  }
  @Delete('products/:id')
  @RequirePermissions('products:archive')
  archiveProduct(@Param('id') id: string) {
    return this.service.archiveProduct(id);
  }

  @Get('materials') @RequirePermissions('materials:view') materials(
    @Query(new ZodPipe(listQuerySchema)) query: ListQuery,
  ) {
    return this.service.materials(query);
  }
  @Get('materials/:id') @RequirePermissions('materials:view') material(
    @Param('id') id: string,
  ) {
    return this.service.material(id);
  }
  @Post('materials') @RequirePermissions('materials:create') createMaterial(
    @Body(new ZodPipe(materialSchema))
    body: {
      usage?: MaterialUsage;
      code: string;
      description: string;
      type: MaterialType;
      unit: string;
      notes?: string;
      active: boolean;
    },
  ) {
    return this.service.createMaterial(body);
  }
  @Patch('materials/:id') @RequirePermissions('materials:edit') updateMaterial(
    @Param('id') id: string,
    @Body(new ZodPipe(materialUpdateSchema))
    body: Partial<{
      usage: MaterialUsage;
      code: string;
      description: string;
      type: MaterialType;
      unit: string;
      notes: string;
      active: boolean;
    }>,
  ) {
    return this.service.updateMaterial(id, body);
  }
  @Delete('materials/:id')
  @RequirePermissions('materials:archive')
  archiveMaterial(@Param('id') id: string) {
    return this.service.archiveMaterial(id);
  }
}
