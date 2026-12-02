import { expect, it } from 'vitest';
import { ResourceScope } from '../src/lifecycle.js';
it('M2-01 cancels generations and releases all owners exactly once in reverse order', () => {
  const scope = new ResourceScope();
  const events: number[] = [];
  const target = new EventTarget();
  scope.own(() => events.push(1));
  scope.own(() => {
    events.push(2);
    throw new Error('failed cleanup');
  });
  scope.listen(target, 'change', () => events.push(3));
  target.dispatchEvent(new Event('change'));
  scope.dispose();
  scope.dispose();
  target.dispatchEvent(new Event('change'));
  scope.own(() => events.push(4));
  expect(events).toEqual([3, 2, 1, 4]);
  expect(scope.signal.aborted).toBe(true);
});
