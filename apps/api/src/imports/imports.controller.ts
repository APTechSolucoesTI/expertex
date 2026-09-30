import {
  Controller,
  Get,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';
import { RequirePermissions } from '../auth/permissions.decorator';
import { ImportsService } from './imports.service';
@Controller('imports')
export class ImportsController {
  constructor(private readonly service: ImportsService) {}
  @Get() @RequirePermissions('imports:view') list() {
    return this.service.list();
  }
  @Post('preview')
  @RequirePermissions('imports:create')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024 } }),
  )
  preview(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.preview(file, user.id);
  }
  @Post(':id/confirm') @RequirePermissions('imports:create') confirm(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.confirm(id, user.id);
  }
}
