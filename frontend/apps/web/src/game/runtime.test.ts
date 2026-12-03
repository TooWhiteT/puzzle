import { expect, it } from 'vitest';
import { LocalClock } from './runtime';
it('elapsed input survives backward wall clock and counts forward wall time across suspend', () => {
  let mono = 100,
    wall = 10000;
  const clock = new LocalClock(
    false,
    () => mono,
    () => wall,
  );
  expect(clock.now()).toBe(0);
  mono += 500;
  wall -= 9000;
  expect(clock.now()).toBe(500);
  mono += 100;
  expect(clock.now()).toBe(600);
  wall = 30000;
  expect(clock.now()).toBe(20000);
  mono = 0;
  wall = 0;
  expect(clock.now()).toBe(20000);
  expect(() => clock.advanceForTest(1)).toThrow();
});
