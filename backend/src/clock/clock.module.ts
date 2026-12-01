import { Module, Global } from '@nestjs/common';
import { ClockService } from './clock.service';
import { ClockController } from './clock.controller';

@Global()
@Module({
  providers: [ClockService],
  exports: [ClockService],
  controllers: [ClockController],
})
export class ClockModule {}
