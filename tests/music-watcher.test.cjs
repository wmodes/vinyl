/**
 * Tests for MusicWatcher, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
globalThis.AlbumEndGuard = require('../js/album-end-guard.js');
const MusicWatcher = require('../js/music-watcher.js');

/** A watcher on a hand-moved clock; returns it, what it told, and the clock. */
function makeWatcher(options = {}) {
  const clock = { now: 0, timers: [] };
  const told = [];
  const watcher = new MusicWatcher({
    pauseSettleMs: 1000,
    resumeSettleMs: 200,
    onChange: (playing) => told.push(playing),
    now: () => clock.now,
    schedule: (fn, ms) => { const t = { fn, at: clock.now + ms }; clock.timers.push(t); return t; },
    cancel: (t) => { clock.timers = clock.timers.filter((other) => other !== t); },
    ...options,
  });
  const advance = (ms) => {
    clock.now += ms;
    const due = clock.timers.filter((t) => t.at <= clock.now);
    clock.timers = clock.timers.filter((t) => t.at > clock.now);
    due.forEach((t) => t.fn());
  };
  return { watcher, told, advance };
}

const state = (paused, position = 0, uri = 'a') => ({ paused, position, track_window: { current_track: { uri } } });
const PLAYING = state(false);
const PAUSED = state(true);

/** A watcher whose turntable asked for music and got it. */
function makePlaying() {
  const w = makeWatcher();
  w.watcher.asked(true);
  w.watcher.update(PLAYING);
  return w;
}

test('music the turntable asked for, and a pause it asked for, are not told', () => {
  const { watcher, told, advance } = makePlaying();
  advance(5000);
  watcher.asked(false);
  watcher.update(PAUSED);
  advance(5000);
  assert.deepEqual(told, []);
});

test('a pause from outside is told once it has held, and only once', () => {
  const { watcher, told, advance } = makePlaying();
  watcher.update(PAUSED);
  advance(600);
  watcher.update(state(true, 5));   // another report of the same pause does not start the wait again
  advance(399);
  assert.deepEqual(told, []);
  advance(1);
  assert.deepEqual(told, [false]);
  watcher.update(PAUSED);
  advance(5000);
  assert.deepEqual(told, [false]);
});

test('a short pause between songs is not told', () => {
  const { watcher, told, advance } = makePlaying();
  watcher.update(PAUSED);
  advance(900);
  watcher.update(PLAYING);
  advance(5000);
  assert.deepEqual(told, []);
});

test('music started from outside is told, whoever paused it', () => {
  const { watcher, told, advance } = makePlaying();
  watcher.asked(false);
  watcher.update(PAUSED);
  watcher.update(PLAYING);
  advance(1000);
  assert.deepEqual(told, [true]);
  watcher.update(PAUSED);
  advance(1000);
  watcher.update(PLAYING);
  advance(1000);
  assert.deepEqual(told, [true, false, true]);
});

test('a last report of the music, late after the turntable paused it, is not a start', () => {
  const { watcher, told, advance } = makePlaying();
  watcher.asked(false);
  watcher.update(PLAYING);
  advance(100);
  watcher.update(PAUSED);
  advance(5000);
  assert.deepEqual(told, []);
});

test('until the music asked for is heard, its not playing yet is not a stop', () => {
  const { watcher, told, advance } = makeWatcher();
  watcher.asked(true);
  watcher.update(PAUSED);
  advance(5000);
  assert.deepEqual(told, []);
  watcher.update(PLAYING);
  watcher.update(PAUSED);
  advance(1000);
  assert.deepEqual(told, [false], 'heard once, a stop counts at once');
});

test('asking forgets a change waiting to be told', () => {
  const { watcher, told, advance } = makePlaying();
  watcher.update(PAUSED);
  advance(500);
  watcher.asked(true);
  advance(5000);
  assert.deepEqual(told, []);
});

test('music gone to another device is a stop, and the watcher knows it is away until it is back', () => {
  const { watcher, told, advance } = makePlaying();
  assert.equal(watcher.isAway(), false);
  watcher.update(null);
  assert.equal(watcher.isAway(), true);
  advance(1000);
  assert.deepEqual(told, [false]);
  watcher.update(PAUSED);
  assert.equal(watcher.isAway(), false);
});

test('the place: counted on while the music runs, and kept from when it left', () => {
  const { watcher, advance } = makeWatcher();
  assert.equal(watcher.place(), null);
  watcher.update(null);
  assert.equal(watcher.place(), null);
  watcher.update(state(false, 30000, 'b'));
  advance(2000);
  assert.deepEqual(watcher.place(), { trackUris: ['b'], positionMs: 32000 });
  watcher.update(null);
  advance(60000);
  watcher.update(null);
  assert.deepEqual(watcher.place(), { trackUris: ['b'], positionMs: 32000 });
  watcher.update(state(true, 40000, 'c'));
  advance(1000);
  assert.deepEqual(watcher.place(), { trackUris: ['c'], positionMs: 40000 }, 'paused: it stays');
});

test('a bad wait falls back with a warning; strict raises', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  for (const [name, fallback] of [['pauseSettleMs', 1000], ['resumeSettleMs', 0]]) {
    assert.equal(makeWatcher({ [name]: -1 }).watcher[name], fallback);
    assert.match(warn.mock.calls.at(-1).arguments[0], new RegExp(name));
    assert.throws(() => makeWatcher({ [name]: 10001, strict: true }), TypeError);
  }
  assert.throws(() => makeWatcher({ onChange: null, strict: true }), TypeError);
});

test('a start from outside is told after its own, shorter wait', () => {
  const { watcher, told, advance } = makePlaying();
  watcher.update(PAUSED);
  advance(1000);
  watcher.update(PLAYING);
  advance(199);
  assert.deepEqual(told, [false]);
  advance(1);
  assert.deepEqual(told, [false, true]);
});

test('a late report of music playing, just after a pause here, is not told', () => {
  const { watcher, told, advance } = makePlaying();
  watcher.asked(false);
  watcher.update(PLAYING);
  advance(150);
  watcher.update(PAUSED);
  advance(5000);
  assert.deepEqual(told, []);
});
