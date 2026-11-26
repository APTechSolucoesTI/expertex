import { Controller, Get, Header, Query } from '@nestjs/common';
import { RequirePermissions } from '../auth/permissions.decorator';
import { DashboardService, type DashboardFilters } from './dashboard.service';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/auth.types';
import { financialVisibility } from './financial-visibility';
import { ZodPipe } from '../common/zod.pipe';
import { dashboardPeriodSchema } from './dashboard-period';
@Controller()
export class DashboardController {
  constructor(private readonly service: DashboardService) {}
  @Get('dashboard/filter-options')
  @RequirePermissions('dashboard:view')
  filterOptions() {
    return this.service.filterOptions();
  }
  @Get('dashboard/overview')
  @RequirePermissions('dashboard:view')
  async overview(
    @Query(new ZodPipe(dashboardPeriodSchema)) filters: DashboardFilters,
    @CurrentUser() user: AuthUser,
  ) {
    return financialVisibility(
      await this.service.overview(filters),
      user.permissions.includes('orders:bill'),
    );
  }
  @Get('dashboard/drilldown')
  @RequirePermissions('dashboard:view')
  async drilldown(
    @Query('metric') metric: string,
    @Query(new ZodPipe(dashboardPeriodSchema)) filters: DashboardFilters,
    @CurrentUser() user: AuthUser,
  ) {
    return financialVisibility(
      await this.service.drilldown(metric, filters),
      user.permissions.includes('orders:bill'),
    );
  }
  @Get('reports') @RequirePermissions('reports:view') async reports(
    @Query(new ZodPipe(dashboardPeriodSchema)) filters: DashboardFilters,
    @CurrentUser() user: AuthUser,
  ) {
    return financialVisibility(
      await this.service.report(filters),
      user.permissions.includes('orders:bill'),
    );
  }
  @Get('reports/export.csv')
  @RequirePermissions('reports:export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header(
    'Content-Disposition',
    'attachment; filename="relatorio-expertex.csv"',
  )
  exportCsv(
    @Query(new ZodPipe(dashboardPeriodSchema)) filters: DashboardFilters,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.reportCsv(
      filters,
      user.permissions.includes('orders:bill'),
    );
  }
}
