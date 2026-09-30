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
import { z } from 'zod';
import { productCategories } from '@expertex/shared';
import { RequirePermissions } from '../auth/permissions.decorator';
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
  @Get('capacities') @RequirePermissions('pcp:view') capacities() {
    return this.service.capacities();
  }
  @Post('capacities') @RequirePermissions('settings:edit') saveCapacity(
    @Body(new ZodPipe(capacitySchema)) body: z.infer<typeof capacitySchema>,
  ) {
    return this.service.saveCapacity(body);
  }
}
