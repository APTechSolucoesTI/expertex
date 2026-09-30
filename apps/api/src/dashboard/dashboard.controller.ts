import { Controller, Get, Header, Query } from '@nestjs/common';
import { RequirePermissions } from '../auth/permissions.decorator';
import { DashboardService, type DashboardFilters } from './dashboard.service';
@Controller()
export class DashboardController {
  constructor(private readonly service: DashboardService) {}
  @Get('dashboard/filter-options')
  @RequirePermissions('dashboard:view')
  filterOptions() {
    return this.service.filterOptions();
  }
  @Get('dashboard/overview') @RequirePermissions('dashboard:view') overview(
    @Query() filters: DashboardFilters,
  ) {
    return this.service.overview(filters);
  }
  @Get('dashboard/drilldown') @RequirePermissions('dashboard:view') drilldown(
    @Query('metric') metric: string,
    @Query() filters: DashboardFilters,
  ) {
    return this.service.drilldown(metric, filters);
  }
  @Get('reports') @RequirePermissions('reports:view') reports(
    @Query() filters: DashboardFilters,
  ) {
    return this.service.report(filters);
  }
  @Get('reports/export.csv')
  @RequirePermissions('reports:export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header(
    'Content-Disposition',
    'attachment; filename="relatorio-expertex.csv"',
  )
  exportCsv(@Query() filters: DashboardFilters) {
    return this.service.reportCsv(filters);
  }
}
