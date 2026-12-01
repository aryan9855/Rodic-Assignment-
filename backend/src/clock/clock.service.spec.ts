import { isTestClockEnabled } from './clock.service';

describe('isTestClockEnabled', () => {
  const previousDevMode = process.env.DEV_MODE;
  const previousTestClock = process.env.ENABLE_TEST_CLOCK;

  afterEach(() => {
    if (previousDevMode === undefined) delete process.env.DEV_MODE;
    else process.env.DEV_MODE = previousDevMode;
    if (previousTestClock === undefined) delete process.env.ENABLE_TEST_CLOCK;
    else process.env.ENABLE_TEST_CLOCK = previousTestClock;
  });

  it('is enabled by DEV_MODE for local development', () => {
    process.env.DEV_MODE = 'true';
    delete process.env.ENABLE_TEST_CLOCK;

    expect(isTestClockEnabled()).toBe(true);
  });

  it('is enabled by the explicit test-clock flag without enabling DEV_MODE', () => {
    process.env.DEV_MODE = 'false';
    process.env.ENABLE_TEST_CLOCK = 'true';

    expect(isTestClockEnabled()).toBe(true);
  });

  it('is disabled when neither flag is enabled', () => {
    process.env.DEV_MODE = 'false';
    process.env.ENABLE_TEST_CLOCK = 'false';

    expect(isTestClockEnabled()).toBe(false);
  });
});
