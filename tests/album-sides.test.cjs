/**
 * Tests for AlbumSides, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.AlbumTimeline = require('../js/album-timeline.js');
globalThis.SideDivider = require('../js/side-divider.js');
const AlbumSides = require('../js/album-sides.js');

const track = (uri, seconds = 60) => ({ uri, name: `name of ${uri}`, artist: `artist of ${uri}`, seconds });
const SIDES = [[track('a'), track('b', 30)], [track('c')], [track('d', 10), track('e', 20)]];

test('each side has its own tracks, first track and length', () => {
  const sides = new AlbumSides(SIDES);
  assert.equal(sides.count, 3);
  assert.deepEqual(sides.trackUris(1), ['a', 'b']);
  assert.deepEqual(sides.trackUris(3), ['d', 'e']);
  assert.deepEqual(sides.firstTrack(3), { name: 'name of d', artist: 'artist of d' });
  assert.equal(sides.timeline(1).totalSeconds, 90);
  assert.equal(sides.timeline(3).elapsedSeconds(['e'], 5000), 15);
});

test('the side a track is on, by any of its URIs', () => {
  const sides = new AlbumSides(SIDES);
  assert.equal(sides.sideOf(['b']), 1);
  assert.equal(sides.sideOf(['elsewhere', 'c']), 2);
  assert.equal(sides.sideOf(['elsewhere']), null);
  assert.equal(sides.sideOf([]), null);
});

test('sides 1 and 2 share a record, 3 and 4 the next', () => {
  assert.equal(AlbumSides.onSameRecord(1, 2), true);
  assert.equal(AlbumSides.onSameRecord(2, 1), true);
  assert.equal(AlbumSides.onSameRecord(2, 3), false);
  assert.equal(AlbumSides.onSameRecord(3, 4), true);
  assert.equal(AlbumSides.onSameRecord(1, 3), false);
});

test('bad sides are never made, there is no side past the last, and nothing given out changes it', () => {
  for (const bad of [null, [], [[]], [[track('a')], []], ['a']]) {
    assert.throws(() => new AlbumSides(bad), TypeError);
  }
  const sides = new AlbumSides(SIDES);
  assert.throws(() => sides.trackUris(0), RangeError);
  assert.throws(() => sides.firstTrack(4), RangeError);
  sides.trackUris(1).push('x');
  sides.firstTrack(1).name = 'x';
  assert.deepEqual(sides.trackUris(1), ['a', 'b']);
  assert.equal(sides.firstTrack(1).name, 'name of a');
  assert.ok(Object.isFrozen(sides));
});
