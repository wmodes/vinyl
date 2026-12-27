/**
 * Tests for ToneArm, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
globalThis.ArmTiming = require('../js/arm-timing.js');
const ToneArm = require('../js/tone-arm.js');

const TIMING = new ArmTiming({ liftSeconds: 0.4, lowerSeconds: 1, quickLowerSeconds: 0.15, swingSeconds: 1.2, hoverSeconds: 0.5 });
const SETTINGS = { firstGrooveDeg: 20, lastGrooveDeg: 40, timing: TIMING };
const near = (actual, expected, what) => assert.ok(Math.abs(actual - expected) < 1e-9, `${what}: ${actual} is not ${expected}`);

/** An arm cued and set down on the first groove. */
function armOnRecord() {
  const arm = new ToneArm(SETTINGS);
  arm.cue();
  arm.move(10);
  arm.lower();
  arm.move(10);
  return arm;
}

test('the arm starts on its rest, down and still', () => {
  const arm = new ToneArm(SETTINGS);
  assert.deepEqual(arm.move(1), { angleDeg: 0, raised: 0 });
  assert.equal(arm.isMoving(), false);
});

test('cueing raises the arm, then swings it over the first groove, where it hangs', () => {
  const arm = new ToneArm(SETTINGS);
  arm.cue();
  assert.equal(arm.isMoving(), true);
  let pose = arm.move(0.2);
  near(pose.raised, 0.5, 'halfway up at half the lift');
  near(pose.angleDeg, 0, 'no swing while lifting');
  pose = arm.move(0.2);
  near(pose.raised, 1, 'up');
  pose = arm.move(0.6);
  near(pose.angleDeg, 10, 'halfway across at half the swing');
  pose = arm.move(0.6);
  assert.deepEqual(pose, { angleDeg: 20, raised: 1 });
  assert.equal(arm.isMoving(), false);
});

test('one frame can finish several moves', () => {
  const arm = new ToneArm(SETTINGS);
  arm.cue();
  assert.deepEqual(arm.move(5), { angleDeg: 20, raised: 1 });
});

test('swings and the lift ease in and out; the lowering is damped', () => {
  const arm = new ToneArm(SETTINGS);
  arm.cue();
  near(arm.move(0.1).raised, ToneArm.easeInOut(0.25), 'lift');
  arm.move(0.3);
  near(arm.move(0.3).angleDeg, 20 * ToneArm.easeInOut(0.25), 'swing');
  arm.move(10);
  arm.lower();
  near(arm.move(0.25).raised, 1 - ToneArm.easeOut(0.25), 'lowering');
  near(ToneArm.easeInOut(0.25), 0.15625, 'ease in and out');
  near(ToneArm.easeOut(0.25), 0.4375, 'ease out');
});

test('with the needle down on the record, the arm tracks the album across the grooves', () => {
  const arm = armOnRecord();
  assert.equal(arm.track(0.5), true);
  assert.equal(arm.move(0).angleDeg, 30);
  assert.equal(arm.track(1), true);
  assert.equal(arm.move(0).angleDeg, 40);
  assert.equal(arm.track(2), true);
  assert.equal(arm.move(0).angleDeg, 40, 'not past the last groove');
  assert.equal(arm.track(-1), true);
  assert.equal(arm.move(0).angleDeg, 20, 'not before the first');
});

test('the arm does not track while raised, moving, or off the record', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const resting = new ToneArm(SETTINGS);
  assert.equal(resting.track(0.5), false);
  const hanging = new ToneArm(SETTINGS);
  hanging.cue();
  hanging.move(10);
  assert.equal(hanging.track(0.5), false, 'raised over the record');
  const lowering = armOnRecord();
  lowering.lift();
  lowering.move(10);
  lowering.lower();
  lowering.move(0.5);
  assert.equal(lowering.track(0.5), false, 'still coming down');
  assert.equal(lowering.move(0).angleDeg, 20);
  assert.equal(armOnRecord().track(NaN), false);
  assert.equal(warn.mock.callCount(), 1);
  assert.throws(() => new ToneArm({ ...SETTINGS, strict: true }).track('x'), TypeError);
});

test('an order just given stops the tracking, before the arm has begun to move', () => {
  const arm = armOnRecord();
  arm.lift();
  assert.equal(arm.track(0.5), false);
  assert.equal(arm.move(0).angleDeg, 20);
});

test('an arm whose grooves run the other way tracks the same', () => {
  const arm = new ToneArm({ ...SETTINGS, firstGrooveDeg: 40, lastGrooveDeg: 20 });
  arm.cue();
  arm.move(10);
  arm.lower();
  arm.move(10);
  assert.equal(arm.track(0.25), true);
  assert.equal(arm.move(0).angleDeg, 35);
});

test('pause and resume: the arm lifts and lowers where it is, taking the lever\'s times', () => {
  const arm = armOnRecord();
  arm.track(0.25);
  arm.lift();
  near(arm.move(0.2).raised, 0.5, 'lifting');
  assert.deepEqual(arm.move(0.2), { angleDeg: 25, raised: 1 });
  arm.lower();
  assert.ok(arm.move(0.99).raised > 0, 'down only at the end of the lowering');
  assert.deepEqual(arm.move(0.01), { angleDeg: 25, raised: 0 });
  assert.equal(arm.isMoving(), false);
});

test('going home: raise, hang, swing to the rest, set down', () => {
  const arm = armOnRecord();
  arm.track(1);
  arm.goHome();
  assert.deepEqual(arm.move(0.4), { angleDeg: 40, raised: 1 });
  assert.deepEqual(arm.move(0.5), { angleDeg: 40, raised: 1 }, 'hangs');
  near(arm.move(0.6).angleDeg, 20, 'halfway home');
  assert.deepEqual(arm.move(0.6), { angleDeg: 0, raised: 1 });
  near(arm.move(0.5).raised, 1 - ToneArm.easeOut(0.5), 'setting down on the rest');
  assert.deepEqual(arm.move(0.5), { angleDeg: 0, raised: 0 });
  assert.equal(arm.isMoving(), false);
});

test('going home from the rest does not bob: it only sets the arm down', () => {
  const arm = new ToneArm(SETTINGS);
  arm.goHome();
  assert.deepEqual(arm.move(0.001), { angleDeg: 0, raised: 0 });
  assert.equal(arm.isMoving(), false);
});

test('a new order replaces the old one from wherever the arm is', () => {
  const arm = armOnRecord();
  arm.track(1);
  arm.goHome();
  const from = arm.move(0.4 + 0.5 + 0.3).angleDeg;   // a quarter of the swing home
  near(from, 40 - 40 * ToneArm.easeInOut(0.25), 'on the way home');
  arm.cue();                                         // another album: back over the first groove
  near(arm.move(0.6).angleDeg, from + (20 - from) / 2, 'already up, so it swings back at once');
  assert.deepEqual(arm.move(0.6), { angleDeg: 20, raised: 1 });
});

test('lowered just before its swing ends, the arm finishes the swing, then sets down on the first groove and tracks', () => {
  const arm = new ToneArm(SETTINGS);
  arm.cue();
  arm.move(0.4 + 1.2 - 0.0001);   // up, and the swing all but done
  arm.lower();
  assert.equal(arm.move(0.0001).angleDeg, 20, 'the swing finished');
  assert.equal(arm.move(10).raised, 0);
  assert.equal(arm.track(0.5), true);
  near(arm.move(0).angleDeg, 30, 'tracking');
});

test('lowered while still lifting, the arm sets down where it is', () => {
  const arm = new ToneArm(SETTINGS);
  arm.cue();
  arm.move(0.2);                  // halfway up, not yet swinging
  arm.lower();
  const pose = arm.move(10);
  assert.deepEqual(pose, { angleDeg: 0, raised: 0 });
});

test('the lever takes time in proportion to how far it goes', () => {
  const arm = armOnRecord();
  arm.lift();
  arm.move(0.2);                // half up
  arm.lower();
  assert.ok(arm.move(0.49).raised > 0);
  assert.equal(arm.move(0.01).raised, 0, 'half a lowering');
});

test('cueing the arm already over the first groove and up does nothing more', () => {
  const arm = new ToneArm(SETTINGS);
  arm.cue();
  arm.move(10);
  arm.cue();
  assert.deepEqual(arm.move(0), { angleDeg: 20, raised: 1 });
  assert.equal(arm.isMoving(), false);
});

test('a bad frame time counts as none', () => {
  const arm = new ToneArm(SETTINGS);
  arm.cue();
  assert.deepEqual(arm.move(NaN), { angleDeg: 0, raised: 0 });
  assert.deepEqual(arm.move(-1), { angleDeg: 0, raised: 0 });
  assert.equal(arm.isMoving(), true);
});

test('bad settings fall back, each with a warning; strict raises', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const arm = new ToneArm({ ...SETTINGS, timing: { liftSeconds: 5 }, firstGrooveDeg: 999 });
  assert.equal(warn.mock.callCount(), 2);
  arm.cue();
  near(arm.move(ArmTiming.FALLBACK.liftSeconds).raised, 1, 'the fallback lift');
  near(arm.move(ArmTiming.FALLBACK.swingSeconds).angleDeg, 20.4, 'the default first groove, after the fallback swing');
  assert.throws(() => new ToneArm({ ...SETTINGS, timing: null, strict: true }), TypeError);
  assert.throws(() => new ToneArm({ ...SETTINGS, lastGrooveDeg: 181, strict: true }), TypeError);
});

test('lowered quickly, the needle lands in the quick time, and the next lowering is unhurried', () => {
  const arm = new ToneArm(SETTINGS);
  arm.cue();
  arm.move(5);
  arm.lower({ quickly: true });
  assert.ok(arm.move(0.1).raised > 0);
  near(arm.move(0.05).raised, 0, 'landed');
  arm.lift();
  arm.move(5);
  arm.lower();
  assert.ok(arm.move(0.5).raised > 0);
});

test('lowered quickly while still swinging: the swing finishes, then it drops', () => {
  const arm = new ToneArm(SETTINGS);
  arm.cue();
  arm.move(1);
  arm.lower({ quickly: true });
  near(arm.move(0.6).raised, 1, 'still swinging');
  near(arm.move(0.15).raised, 0, 'dropped');
});
