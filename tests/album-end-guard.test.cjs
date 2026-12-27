/**
 * Tests for AlbumEndGuard, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
const AlbumEndGuard = require('../js/album-end-guard.js');

const { LAST_TRACK_ENDED, LEFT_THE_ALBUM } = AlbumEndGuard.REASON;

/** A guard with a fake timer; returns it and what it did. */
function makeGuard(leadMs = 500) {
  const timers = [];
  const ends = [];
  const record = { pauses: 0 };
  const guard = new AlbumEndGuard({
    leadMs,
    pause: () => { record.pauses += 1; },
    onEnd: (reason, trackUris) => { ends.push(reason); record.endedOn = trackUris; },
    schedule: (fn, ms) => { const t = { fn, ms, cancelled: false }; timers.push(t); return t; },
    cancel: (t) => { t.cancelled = true; },
  });
  const live = () => timers.filter((t) => !t.cancelled);
  return { guard, timers, live, ends, record };
}

/** An SDK-like state. */
function state(uri, { position = 0, duration = 10000, paused = false, linkedFrom = null } = {}) {
  return {
    position,
    duration,
    paused,
    track_window: { current_track: { uri, name: uri, linked_from: linkedFrom ? { uri: linkedFrom } : null } },
  };
}

test('does nothing before an album is watched', () => {
  const { guard, timers, record } = makeGuard();
  guard.update(state('x'));
  assert.equal(timers.length, 0);
  assert.equal(record.pauses, 0);
});

test('no pause is armed while an earlier track plays', () => {
  const { guard, live, record } = makeGuard();
  guard.watch(['a', 'b', 'c']);
  guard.update(state('a', { position: 1000 }));
  assert.equal(live().length, 0);
  assert.equal(record.pauses, 0);
});

test('the last track arms a pause the lead time before its end', () => {
  const { guard, live } = makeGuard(500);
  guard.watch(['a', 'b', 'c']);
  guard.update(state('c', { position: 1000, duration: 10000 }));
  assert.equal(live().length, 1);
  assert.equal(live()[0].ms, 8500);
});

test('the pause fires: pauses and reports the last track ended, once', () => {
  const { guard, live, ends, record } = makeGuard();
  guard.watch(['a', 'c']);
  guard.update(state('c'));
  live()[0].fn();
  assert.equal(record.pauses, 1);
  assert.deepEqual(ends, [LAST_TRACK_ENDED]);
});

test('a new state re-times the pause and cancels the old one', () => {
  const { guard, timers, live } = makeGuard(0);
  guard.watch(['c']);
  guard.update(state('c', { position: 1000 }));
  guard.update(state('c', { position: 5000 }));
  assert.equal(timers[0].cancelled, true);
  assert.equal(live().length, 1);
  assert.equal(live()[0].ms, 5000);
});

test('pausing the last track disarms the pause', () => {
  const { guard, live } = makeGuard();
  guard.watch(['c']);
  guard.update(state('c'));
  guard.update(state('c', { paused: true }));
  assert.equal(live().length, 0);
});

test('near the very end the wait is never negative', () => {
  const { guard, live } = makeGuard(500);
  guard.watch(['c']);
  guard.update(state('c', { position: 9800, duration: 10000 }));
  assert.equal(live()[0].ms, 0);
});

test('a relinked copy of the last track counts as the last track', () => {
  const { guard, live, record } = makeGuard();
  guard.watch(['a', 'c']);
  guard.update(state('other-copy', { linkedFrom: 'c' }));
  assert.equal(record.pauses, 0);
  assert.equal(live().length, 1);
});

test('a playing track not on the album is paused and ends the album', () => {
  const { guard, ends, record } = makeGuard();
  guard.watch(['a', 'b']);
  guard.update(state('stray'));
  assert.equal(record.pauses, 1);
  assert.deepEqual(ends, [LEFT_THE_ALBUM]);
});

test('a stray track is paused again on every playing state, but the end is reported once', () => {
  const { guard, ends, record } = makeGuard();
  guard.watch(['a']);
  guard.update(state('stray'));
  guard.update(state('stray', { position: 100 }));
  assert.equal(record.pauses, 2);
  assert.equal(ends.length, 1);
});

test('a paused stray track is left alone', () => {
  const { guard, record } = makeGuard();
  guard.watch(['a']);
  guard.update(state('stray', { paused: true }));
  assert.equal(record.pauses, 0);
});

test('playing an album track again makes the album live: the next end is reported again', () => {
  const { guard, ends } = makeGuard();
  guard.watch(['a', 'c']);
  guard.update(state('stray'));
  guard.update(state('c'));
  guard.update(state('stray'));
  assert.deepEqual(ends, [LEFT_THE_ALBUM, LEFT_THE_ALBUM]);
});

test('a paused album track does not make the album live again', () => {
  const { guard, ends } = makeGuard();
  guard.watch(['a', 'c']);
  guard.update(state('stray'));
  guard.update(state('c', { paused: true }));
  guard.update(state('stray'));
  assert.equal(ends.length, 1);
});

test('watching a new album clears the old end and the old pause', () => {
  const { guard, live, ends } = makeGuard();
  guard.watch(['c']);
  guard.update(state('c'));
  guard.watch(['x', 'y']);
  assert.equal(live().length, 0);
  guard.update(state('c'));
  assert.deepEqual(ends, [LEFT_THE_ALBUM]);
});

test('stopWatching ignores everything after', () => {
  const { guard, record, live } = makeGuard();
  guard.watch(['c']);
  guard.update(state('c'));
  guard.stopWatching();
  guard.update(state('stray'));
  assert.equal(record.pauses, 0);
  assert.equal(live().length, 0);
});

test('states without a current track are ignored', () => {
  const { guard, record } = makeGuard();
  guard.watch(['a']);
  guard.update(null);
  guard.update({ paused: false, track_window: { current_track: null } });
  assert.equal(record.pauses, 0);
});

test('a bad lead time falls back with a warning; strict raises', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { guard, live } = makeGuard(-1);
  guard.watch(['c']);
  guard.update(state('c', { position: 0, duration: 10000 }));
  assert.equal(live()[0].ms, 9500);
  assert.equal(warn.mock.callCount(), 1);
  assert.throws(() => new AlbumEndGuard({ leadMs: -1, pause() {}, onEnd() {}, strict: true }), TypeError);
});

test('isOnAlbum: album tracks (or their relinked originals) only', () => {
  const { guard } = makeGuard();
  assert.equal(guard.isOnAlbum(state('a')), false);
  guard.watch(['a', 'b', 'c']);
  assert.equal(guard.isOnAlbum(state('b')), true);
  assert.equal(guard.isOnAlbum(state('x', { linkedFrom: 'c' })), true);
  assert.equal(guard.isOnAlbum(state('x')), false);
  assert.equal(guard.isOnAlbum(null), false);
  assert.equal(guard.isOnAlbum({ track_window: {} }), false);
});

test('isLastTrack: the album\'s last track only', () => {
  const { guard } = makeGuard();
  assert.equal(guard.isLastTrack(state('c')), false);
  guard.watch(['a', 'b', 'c']);
  assert.equal(guard.isLastTrack(state('c')), true);
  assert.equal(guard.isLastTrack(state('x', { linkedFrom: 'c' })), true);
  assert.equal(guard.isLastTrack(state('b')), false);
  assert.equal(guard.isLastTrack(null), false);
  guard.stopWatching();
  assert.equal(guard.isLastTrack(state('c')), false);
});

test('an end says which track was playing, by all its URIs', () => {
  const { guard, live, record } = makeGuard();
  guard.watch(['a', 'c']);
  guard.update(state('elsewhere', { linkedFrom: 'c' }));
  live()[0].fn();
  assert.deepEqual(record.endedOn, ['elsewhere', 'c']);
  guard.watch(['a', 'c']);
  guard.update(state('stray', { linkedFrom: 'd' }));
  assert.deepEqual(record.endedOn, ['stray', 'd']);
});

test('music gone to another device: the last track\'s pause is disarmed', () => {
  const { guard, live } = makeGuard();
  guard.watch(['c']);
  guard.update(state('c'));
  assert.equal(live().length, 1);
  guard.update(null);
  assert.equal(live().length, 0);
});
