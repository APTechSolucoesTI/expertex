import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { MaterialSalesService } from './material-sales.service';
@Module({
  controllers: [DashboardController],
  providers: [DashboardService, MaterialSalesService],
})
export class DashboardModule {}
