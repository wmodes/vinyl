/**
 * Tests for RecordHand, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
const RecordHand = require('../js/record-hand.js');

const near = (actual, expected, what) => assert.ok(Math.abs(actual - expected) < 1e-9, `${what}: ${actual} is not ${expected}`);

test('the record starts on the platter, still', () => {
  const hand = new RecordHand({ liftSeconds: 0.15 });
  assert.deepEqual(hand.move(1), { xPx: 0, raised: 0, turnedDeg: 0 });
  assert.equal(hand.isMoving(), false);
});

test('taking off: raised first, then carried out of sight by the time given', () => {
  const hand = new RecordHand({ liftSeconds: 0.2 });
  hand.takeOff(1, -1000);
  near(hand.move(0.1).raised, RecordHand.easeOut(0.5), 'raising');
  assert.equal(hand.move(0).xPx, 0, 'not carried while raising');
  assert.deepEqual(hand.move(0.1), { xPx: 0, raised: 1, turnedDeg: 0 });
  near(hand.move(0.4).xPx, -500, 'halfway out at half the carry');
  assert.deepEqual(hand.move(0.4), { xPx: -1000, raised: 1, turnedDeg: 0 });
  assert.equal(hand.isMoving(), false);
});

test('putting on: in sight raised, carried over the platter, then set down by the time given', () => {
  const hand = new RecordHand({ liftSeconds: 0.2 });
  hand.putOn(1, -1000);
  assert.deepEqual(hand.move(0), { xPx: -1000, raised: 1, turnedDeg: 0 });
  near(hand.move(0.4).xPx, -500, 'halfway in');
  assert.deepEqual(hand.move(0.4), { xPx: 0, raised: 1, turnedDeg: 0 });
  near(hand.move(0.1).raised, 1 - RecordHand.easeIn(0.5), 'setting down');
  assert.deepEqual(hand.move(0.1), { xPx: 0, raised: 0, turnedDeg: 0 });
  assert.equal(hand.isMoving(), false);
});

test('a short time: the raising takes at most half of it', () => {
  const hand = new RecordHand({ liftSeconds: 0.5 });
  hand.takeOff(0.4, -100);
  assert.equal(hand.move(0.2).raised, 1);
  near(hand.move(0.1).xPx, -50, 'carried in the other half');
});

test('a new order replaces the old from where the record is', () => {
  const hand = new RecordHand({ liftSeconds: 0.2 });
  hand.takeOff(1, -1000);
  hand.move(0.6);                 // raised, halfway out
  hand.takeOff(0.4, -2000);       // further, faster
  assert.equal(hand.move(0.2).raised, 1, 'already up');
  near(hand.move(0.2).xPx, -2000, 'carried on from where it was');
});

test('a new order replaces the old mid-move, carrying on from where the record is', () => {
  const hand = new RecordHand({ liftSeconds: 0.2 });
  hand.takeOff(1, -1000);
  hand.move(0.1);                 // halfway up
  hand.putOn(0.5, -500);          // now coming in from the left instead
  near(hand.move(0.1).xPx, -500 + 500 * RecordHand.easeInOut(1 / 3), 'a third of the carry in, from -500');
});

test('a frame of no time or less moves nothing', () => {
  const hand = new RecordHand({ liftSeconds: 0.2 });
  hand.takeOff(1, -100);
  assert.deepEqual(hand.move(-0.5), { xPx: 0, raised: 0, turnedDeg: 0 });
  assert.deepEqual(hand.move(Infinity), { xPx: 0, raised: 0, turnedDeg: 0 });
  assert.equal(hand.isMoving(), true);
});

test('an order longer than a minute is refused: the record goes at once, with a warning', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const hand = new RecordHand({ liftSeconds: 0.2 });
  hand.takeOff(61, -100);
  assert.equal(warn.mock.callCount(), 1);
  assert.deepEqual(hand.move(0), { xPx: -100, raised: 1, turnedDeg: 0 });
});

test('the easings run from 0 to 1', () => {
  for (const ease of [RecordHand.easeInOut, RecordHand.easeOut, RecordHand.easeIn]) {
    assert.equal(ease(0), 0);
    assert.equal(ease(1), 1);
  }
  near(RecordHand.easeInOut(0.25), 0.15625, 'ease in and out');
  near(RecordHand.easeOut(0.25), 0.4375, 'ease out');
  near(RecordHand.easeIn(0.25), 0.0625, 'ease in');
});

test('bad orders and settings fall back, each with a warning; strict raises', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const hand = new RecordHand({ liftSeconds: -1 });
  assert.equal(warn.mock.callCount(), 1);
  hand.putOn(NaN, 'left');        // no time, no place: straight down on the platter
  assert.equal(warn.mock.callCount(), 3);
  assert.deepEqual(hand.move(0), { xPx: 0, raised: 0, turnedDeg: 0 });
  assert.deepEqual(hand.move(NaN), { xPx: 0, raised: 0, turnedDeg: 0 });
  assert.throws(() => new RecordHand({ liftSeconds: 0.1, strict: true }).takeOff(-1, 0), TypeError);
  assert.throws(() => new RecordHand({ liftSeconds: 11, strict: true }), TypeError);
});

test('turning over: raised, turned all the way, then set down flat by the time given', () => {
  const hand = new RecordHand({ liftSeconds: 0.2 });
  hand.turnOver(1.4);
  near(hand.move(0.1).raised, RecordHand.easeOut(0.5), 'raising');
  assert.deepEqual(hand.move(0.1), { xPx: 0, raised: 1, turnedDeg: 0 }, 'not turned while raising');
  near(hand.move(0.25).turnedDeg, 180 * RecordHand.easeInOut(0.25), 'turning');
  near(hand.move(0.25).turnedDeg, 90, 'edge-on halfway');
  assert.equal(hand.move(0.5).turnedDeg, 0, 'over, so flat again');
  assert.equal(hand.move(0).raised, 1, 'still up');
  near(hand.move(0.1).raised, 1 - RecordHand.easeIn(0.5), 'setting down');
  assert.deepEqual(hand.move(0.1), { xPx: 0, raised: 0, turnedDeg: 0 });
  assert.equal(hand.isMoving(), false);
});

test('turning over in a short time: raising and setting down take a third each at most', () => {
  const hand = new RecordHand({ liftSeconds: 0.5 });
  hand.turnOver(0.6);
  const up = hand.move(0.2);
  near(up.raised, 1, 'up after a third');
  near(up.turnedDeg, 0, 'not turned yet');
  near(hand.move(0.1).turnedDeg, 90, 'turning in the middle third');
});

test('a record taken off halfway over is laid flat the nearer way, then carried off', () => {
  for (const [seconds, turned, flatter] of [[0.45, 'under', -1], [0.95, 'over', 1]]) {
    const hand = new RecordHand({ liftSeconds: 0.2 });
    hand.turnOver(1.4);
    const caught = hand.move(seconds).turnedDeg;
    hand.takeOff(1, -1000);
    const next = hand.move(0.1);
    assert.equal(Math.sign(next.turnedDeg - caught), flatter, `caught ${turned} halfway`);
    assert.equal(next.raised, 1);
    assert.deepEqual(hand.move(0.1), { xPx: 0, raised: 1, turnedDeg: 0 });
    near(hand.move(0.8).xPx, -1000, 'carried off');
  }
});

test('a record put on is flat, whatever was being done with the last one', () => {
  const hand = new RecordHand({ liftSeconds: 0.2 });
  hand.turnOver(1.4);
  hand.move(0.6);
  hand.putOn(1, -1000);
  assert.deepEqual(hand.move(0), { xPx: -1000, raised: 1, turnedDeg: 0 });
});
