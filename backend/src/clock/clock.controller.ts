import { Controller, Post, Body, Get, UseGuards, Req, ForbiddenException } from '@nestjs/common';
import { ClockService, isTestClockEnabled } from './clock.service';
import { AuditService } from '../audit/audit.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { getDb } from '../db';

@Controller('api/dev/clock')
export class ClockController {
  constructor(
    private readonly clockService: ClockService,
    private readonly auditService: AuditService,
  ) {}

  private assertTestClockEnabled() {
    if (!isTestClockEnabled()) {
      throw new ForbiddenException('Test clock is disabled');
    }
  }

  @Get()
  async getCurrent() {
    const now = await this.clockService.now();
    const testClockEnabled = isTestClockEnabled();
    let isActive = false;
    if (testClockEnabled) {
      try {
        const row = await getDb()('test_clock').select('is_active').first();
        isActive = !!row?.is_active;
      } catch {}
    }
    return { current_time: now.toISOString(), test_clock_enabled: testClockEnabled, is_active: isActive };
  }

  @Post('set')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  async set(@Req() req: any, @Body() body: { time: string }) {
    this.assertTestClockEnabled();
    const prev = await this.clockService.now();
    const target = new Date(body.time);
    await this.clockService.set(target);
    await this.auditService.log({
      entityType: 'test_clock',
      entityId: 1,
      action: 'test_clock_set',
      oldValue: { current_time: prev.toISOString() },
      newValue: { current_time: target.toISOString() },
      performedBy: req.user?.id || null,
      timestamp: target,
    });
    return { current_time: target.toISOString(), is_active: true };
  }

  @Post('advance')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  async advance(@Req() req: any, @Body() body: { days?: number; hours?: number }) {
    this.assertTestClockEnabled();
    const prev = await this.clockService.now();
    const next = await this.clockService.advance(body.days || 0, body.hours || 0);
    await this.auditService.log({
      entityType: 'test_clock',
      entityId: 1,
      action: 'test_clock_advance',
      oldValue: { current_time: prev.toISOString() },
      newValue: { current_time: next.toISOString(), days: body.days || 0, hours: body.hours || 0 },
      performedBy: req.user?.id || null,
      timestamp: next,
    });
    return { current_time: next.toISOString(), is_active: true };
  }

  @Post('reset')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  async reset(@Req() req: any) {
    this.assertTestClockEnabled();
    const prev = await this.clockService.now();
    await this.clockService.reset();
    const now = await this.clockService.now();
    await this.auditService.log({
      entityType: 'test_clock',
      entityId: 1,
      action: 'test_clock_reset',
      oldValue: { current_time: prev.toISOString() },
      newValue: { current_time: now.toISOString(), is_active: false },
      performedBy: req.user?.id || null,
      timestamp: now,
    });
    return { current_time: now.toISOString(), is_active: false, message: 'Clock reset to real time' };
  }
}
