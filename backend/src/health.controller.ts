import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { getDb } from './db';
import { ClockService, isTestClockEnabled } from './clock/clock.service';

@Controller('api/health')
export class HealthController {
  constructor(private readonly clockService: ClockService) {}

  @Get()
  async check() {
    try {
      await getDb().raw('SELECT 1');
      const now = await this.clockService.now();
      return {
        status: 'ok',
        db: 'connected',
        environment: process.env.NODE_ENV || 'development',
        dev_mode: process.env.DEV_MODE === 'true',
        test_clock_enabled: isTestClockEnabled(),
        time_utc: now.toISOString(),
      };
    } catch (err: any) {
      throw new ServiceUnavailableException({
        status: 'error',
        db: 'disconnected',
        message: err.message,
      });
    }
  }
}
