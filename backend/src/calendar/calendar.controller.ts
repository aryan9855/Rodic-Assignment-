import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CalendarService } from './calendar.service';
import { ClockService } from '../clock/clock.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { toIST } from '../working-day/calculator';

@Controller('api/calendar')
@UseGuards(JwtAuthGuard)
export class CalendarController {
  constructor(
    private readonly calendarService: CalendarService,
    private readonly clockService: ClockService,
  ) {}

  @Get()
  async getCalendar(
    @Query('year') year?: number,
    @Query('month') month?: number,
    @Query('grievance_id') grievanceId?: number,
    @Query('officer_id') officerId?: number,
  ) {
    const nowIST = toIST(await this.clockService.now());
    const y = year ? Number(year) : nowIST.getUTCFullYear();
    const m = month ? Number(month) : nowIST.getUTCMonth() + 1;
    return this.calendarService.getMonthCalendar(
      y,
      m,
      grievanceId ? Number(grievanceId) : undefined,
      officerId ? Number(officerId) : undefined,
    );
  }
}
