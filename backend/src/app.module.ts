import { Module } from '@nestjs/common';
import { ClockModule } from './clock/clock.module';
import { AuthModule } from './auth/auth.module';
import { AuditModule } from './audit/audit.module';
import { NotificationsModule } from './notifications/notifications.module';
import { GrievancesModule } from './grievances/grievances.module';
import { EscalationModule } from './escalation/escalation.module';
import { AdminModule } from './admin/admin.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { CalendarModule } from './calendar/calendar.module';
import { EvidenceModule } from './evidence/evidence.module';
import { HealthController } from './health.controller';

@Module({
  controllers: [HealthController],
  imports: [
    ClockModule,
    AuthModule,
    AuditModule,
    NotificationsModule,
    GrievancesModule,
    EscalationModule,
    AdminModule,
    DashboardModule,
    CalendarModule,
    EvidenceModule,
  ],
})
export class AppModule {}
