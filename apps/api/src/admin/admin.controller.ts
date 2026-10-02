import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import { productCategories } from '@expertex/shared';
import { RequirePermissions } from '../auth/permissions.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';
import { ZodPipe } from '../common/zod.pipe';
import { AdminService } from './admin.service';

const userSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8),
  active: z.boolean().default(true),
  roleIds: z.array(z.string().uuid()).min(1),
});
const roleSchema = z.object({
  name: z.string().min(2),
  description: z.string().max(500).optional(),
  permissionIds: z.array(z.string().uuid()),
});
const capacitySchema = z.object({
  category: z.enum(productCategories),
  date: z.string(),
  capacity: z.coerce.number().positive(),
  unit: z.string().min(1),
});
const dailyCapacitySchema = z.object({
  capacity: z.coerce.number().positive().max(999999999.999).multipleOf(0.001),
  unit: z.string().trim().toUpperCase().min(1).max(20),
  workingDays: z
    .array(z.number().int().min(0).max(6))
    .min(1)
    .max(7)
    .refine((days) => new Set(days).size === days.length),
});
const capacityExceptionSchema = z.object({
  date: z.iso.date(),
  capacity: z.coerce
    .number()
    .nonnegative()
    .max(999999999.999)
    .multipleOf(0.001),
  note: z.string().trim().max(240).optional(),
});
const skuFamilySchema = z.object({
  name: z.string().trim().min(2).max(120),
  active: z.boolean(),
});
const skuResyncSchema = z.object({
  prefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,12}$/, 'Use de 2 a 12 letras ou números.'),
  confirmation: z.literal('RESSINCRONIZAR'),
});
@Controller()
export class AdminController {
  constructor(private readonly service: AdminService) {}
  @Get('users') @RequirePermissions('users:view') users() {
    return this.service.users();
  }
  @Post('users') @RequirePermissions('users:create') createUser(
    @Body(new ZodPipe(userSchema)) body: z.infer<typeof userSchema>,
  ) {
    return this.service.createUser(body);
  }
  @Patch('users/:id') @RequirePermissions('users:edit') updateUser(
    @Param('id') id: string,
    @Body(new ZodPipe(userSchema.partial()))
    body: Partial<z.infer<typeof userSchema>>,
  ) {
    return this.service.updateUser(id, body);
  }
  @Get('roles') @RequirePermissions('roles:view') roles() {
    return this.service.roles();
  }
  @Get('permissions') @RequirePermissions('roles:view') permissions() {
    return this.service.permissions();
  }
  @Post('roles') @RequirePermissions('roles:create') createRole(
    @Body(new ZodPipe(roleSchema)) body: z.infer<typeof roleSchema>,
  ) {
    return this.service.createRole(body);
  }
  @Patch('roles/:id') @RequirePermissions('roles:edit') updateRole(
    @Param('id') id: string,
    @Body(new ZodPipe(roleSchema.partial()))
    body: Partial<z.infer<typeof roleSchema>>,
  ) {
    return this.service.updateRole(id, body);
  }
  @Delete('roles/:id') @RequirePermissions('roles:archive') deleteRole(
    @Param('id') id: string,
  ) {
    return this.service.deleteRole(id);
  }
  @Get('audit') @RequirePermissions('audit:view') audit(
    @Query('page') page?: string,
    @Query('search') search?: string,
  ) {
    return this.service.audit(Number(page || 1), search);
  }
  @Get('settings') @RequirePermissions('settings:view') settings() {
    return this.service.settings();
  }
  @Patch('settings/:key') @RequirePermissions('settings:edit') saveSetting(
    @Param('key') key: string,
    @Body() body: { value: unknown },
  ) {
    return this.service.saveSetting(key, body.value);
  }
  @Get('product-sku-families')
  @RequirePermissions('products:view')
  productSkuFamilies() {
    return this.service.productSkuFamilies();
  }
  @Patch('product-sku-families/:id')
  @RequirePermissions('settings:edit')
  updateProductSkuFamily(
    @Param('id') id: string,
    @Body(new ZodPipe(skuFamilySchema.partial()))
    body: Partial<z.infer<typeof skuFamilySchema>>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.updateProductSkuFamily(id, body, user.id);
  }
  @Post('product-sku-families/:id/resync')
  @RequirePermissions('settings:edit')
  resyncProductSkuFamily(
    @Param('id') id: string,
    @Body(new ZodPipe(skuResyncSchema))
    body: z.infer<typeof skuResyncSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.resyncProductSkuFamily(id, body.prefix, user.id);
  }
  @Get('capacities') @RequirePermissions('pcp:view') capacities() {
    return this.service.capacities();
  }
  @Get('capacities/config')
  @RequirePermissions('settings:view')
  capacityConfig() {
    return this.service.capacityConfig();
  }
  @Put('capacities/default')
  @RequirePermissions('settings:edit')
  saveDailyCapacity(
    @Body(new ZodPipe(dailyCapacitySchema))
    body: z.infer<typeof dailyCapacitySchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.saveDailyCapacity(body, user.id);
  }
  @Post('capacities/exceptions')
  @RequirePermissions('settings:edit')
  saveCapacityException(
    @Body(new ZodPipe(capacityExceptionSchema))
    body: z.infer<typeof capacityExceptionSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.saveCapacityException(body, user.id);
  }
  @Delete('capacities/exceptions/:id')
  @RequirePermissions('settings:edit')
  removeCapacityException(
    @Param('id', new ZodPipe(z.string().uuid())) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.removeCapacityException(id, user.id);
  }
  @Post('capacities') @RequirePermissions('settings:edit') saveCapacity(
    @Body(new ZodPipe(capacitySchema)) body: z.infer<typeof capacitySchema>,
  ) {
    return this.service.saveCapacity(body);
  }
}
