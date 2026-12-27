/**
 * Tests for ArmTiming, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const ArmTiming = require('../js/arm-timing.js');

const TIMES = { liftSeconds: 0.4, lowerSeconds: 1, quickLowerSeconds: 0.15, swingSeconds: 1.2, hoverSeconds: 0.5 };

test('the times are kept, frozen; cueing is the lift and the swing', () => {
  const timing = new ArmTiming(TIMES);
  assert.equal(timing.liftSeconds, 0.4);
  assert.equal(timing.lowerSeconds, 1);
  assert.equal(timing.swingSeconds, 1.2);
  assert.equal(timing.hoverSeconds, 0.5);
  assert.equal(timing.cueSeconds(), 1.6);
  assert.equal(timing.clearSeconds(), 2.1);
  assert.ok(Object.isFrozen(timing));
});

test('times from 0 to 10 seconds are allowed', () => {
  assert.equal(new ArmTiming({ ...TIMES, liftSeconds: 0 }).liftSeconds, 0);
  assert.equal(new ArmTiming({ ...TIMES, hoverSeconds: 10 }).hoverSeconds, 10);
});

test('a bad timing is never made', () => {
  for (const name of Object.keys(TIMES)) {
    for (const bad of [-0.1, 10.1, NaN, '1', undefined]) {
      assert.throws(() => new ArmTiming({ ...TIMES, [name]: bad }), TypeError, `${name} ${bad}`);
    }
  }
});

test('the fallback is a frozen timing with the shipped times', () => {
  assert.ok(ArmTiming.FALLBACK instanceof ArmTiming);
  assert.deepEqual({ ...ArmTiming.FALLBACK }, { liftSeconds: 0.4, lowerSeconds: 1, quickLowerSeconds: 0.15, swingSeconds: 1.2, hoverSeconds: 0.4 });
});
