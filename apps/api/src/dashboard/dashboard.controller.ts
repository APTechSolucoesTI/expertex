import { Controller, Get, Header, Query } from '@nestjs/common';
import { ProductCategory } from '@prisma/client';
import { RequirePermissions } from '../auth/permissions.decorator';
import { DashboardService } from './dashboard.service';
type Filters = {
  from?: string;
  to?: string;
  customerId?: string;
  category?: ProductCategory;
  status?: string;
  outsourced?: string;
};
@Controller()
export class DashboardController {
  constructor(private readonly service: DashboardService) {}
  @Get('dashboard/overview') @RequirePermissions('dashboard:view') overview(
    @Query() filters: Filters,
  ) {
    return this.service.overview(filters);
  }
  @Get('dashboard/drilldown') @RequirePermissions('dashboard:view') drilldown(
    @Query('metric') metric: string,
    @Query() filters: Filters,
  ) {
    return this.service.drilldown(metric, filters);
  }
  @Get('reports') @RequirePermissions('reports:view') reports(
    @Query() filters: Filters,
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
  exportCsv(@Query() filters: Filters) {
    return this.service.reportCsv(filters);
  }
}
