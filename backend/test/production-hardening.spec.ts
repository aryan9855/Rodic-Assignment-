import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { AppModule } from '../src/app.module';
import { HealthController } from '../src/health.controller';
import { ClockController } from '../src/clock/clock.controller';
import { getJwtSecret } from '../src/auth/jwt-secret';
import { getDb } from '../src/db';

describe('Production Hardening & Health Check', () => {
  let module: TestingModule;
  let healthController: HealthController;
  let clockController: ClockController;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    healthController = module.get(HealthController);
    clockController = module.get(ClockController);
  });

  afterAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DEV_MODE = 'true';
    await module.close();
    await getDb().destroy();
  });

  it('GET /api/health confirms PostgreSQL connectivity', async () => {
    const res = await healthController.check();
    expect(res.status).toBe('ok');
    expect(res.db).toBe('connected');
    expect(res.time_utc).toBeTruthy();
  });

  it('rejects placeholder JWT_SECRET in NODE_ENV=production', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.JWT_SECRET;
    try {
      process.env.NODE_ENV = 'production';
      process.env.JWT_SECRET = 'change_this_to_a_random_secret_at_least_32_chars';
      expect(() => getJwtSecret()).toThrow(/FATAL: JWT_SECRET/);

      process.env.JWT_SECRET = 'a_real_strong_secret_key_that_is_over_32_characters_long';
      expect(getJwtSecret()).toBe('a_real_strong_secret_key_that_is_over_32_characters_long');
    } finally {
      process.env.NODE_ENV = prevEnv;
      process.env.JWT_SECRET = prevSecret;
    }
  });

  it('disables test clock mutations when DEV_MODE=false', async () => {
    const prevDev = process.env.DEV_MODE;
    const prevTestClock = process.env.ENABLE_TEST_CLOCK;
    try {
      process.env.DEV_MODE = 'false';
      delete process.env.ENABLE_TEST_CLOCK;
      await expect(
        clockController.set({ user: { id: 1 } }, { time: '2026-01-01T00:00:00Z' }),
      ).rejects.toThrow(ForbiddenException);
    } finally {
      if (prevDev === undefined) delete process.env.DEV_MODE;
      else process.env.DEV_MODE = prevDev;
      if (prevTestClock === undefined) delete process.env.ENABLE_TEST_CLOCK;
      else process.env.ENABLE_TEST_CLOCK = prevTestClock;
    }
  });
});
