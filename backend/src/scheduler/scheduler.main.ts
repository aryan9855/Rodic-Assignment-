import { loadRootEnv } from '../db';
loadRootEnv();

import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { EscalationService } from '../escalation/escalation.service';
import { ClockService } from '../clock/clock.service';
import { NotificationsService } from '../notifications/notifications.service';

async function bootstrap() {
  if (
    process.env.ENABLE_EMAIL_NOTIFICATIONS === 'true' &&
    (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL)
  ) {
    throw new Error('Email notifications are enabled but RESEND_API_KEY or RESEND_FROM_EMAIL is missing');
  }

  const pid = process.pid;
  console.log(`[Scheduler Process ${pid}] Starting background SLA Escalation Engine...`);

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  const escalationService = app.get(EscalationService);
  const clockService = app.get(ClockService);
  const notificationsService = app.get(NotificationsService);

  console.log(`[Scheduler Process ${pid}] Connected to database and ready.`);

  const intervalMs = 5000; // Check every 5 seconds
  let isRunning = false;

  const cycle = async () => {
    if (isRunning) return;
    isRunning = true;
    try {
      const now = await clockService.now();
      const res = await escalationService.runEscalationCycle(now);
      if (res.escalatedCount > 0 || res.breachedCount > 0 || res.autoClosedCount > 0 || res.duplicateRejections > 0) {
        console.log(
          `[Scheduler ${pid}] Cycle at ${now.toISOString()} -> Escalated: ${res.escalatedCount}, Breached: ${res.breachedCount}, Auto-Closed: ${res.autoClosedCount}, Duplicate Rejections: ${res.duplicateRejections}`,
        );
      }
      await notificationsService.deliverPendingEmails();
    } catch (err: any) {
      console.error(`[Scheduler ${pid}] Error in escalation cycle:`, err.message);
    } finally {
      isRunning = false;
    }
  };

  // Run initial cycle immediately on boot (ensures restart survival)
  await cycle();

  const intervalId = setInterval(cycle, intervalMs);

  const shutdown = async () => {
    console.log(`[Scheduler ${pid}] Shutting down gracefully...`);
    clearInterval(intervalId);
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Fatal scheduler crash:', err);
  process.exit(1);
});
