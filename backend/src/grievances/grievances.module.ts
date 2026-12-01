import { Module } from '@nestjs/common';
import { GrievancesService } from './grievances.service';
import { GrievancesController } from './grievances.controller';
import { LookupsController } from './lookups.controller';

@Module({
  providers: [GrievancesService],
  controllers: [GrievancesController, LookupsController],
  exports: [GrievancesService],
})
export class GrievancesModule {}
