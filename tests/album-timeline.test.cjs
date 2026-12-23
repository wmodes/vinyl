/**
 * Tests for AlbumTimeline, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const AlbumTimeline = require('../js/album-timeline.js');

const TRACKS = [{ uri: 'a', seconds: 100 }, { uri: 'b', seconds: 50.5 }, { uri: 'c', seconds: 200 }];

test('the album runs as long as its tracks together', () => {
  assert.equal(new AlbumTimeline(TRACKS).totalSeconds, 350.5);
  assert.equal(new AlbumTimeline([]).totalSeconds, 0);
});

test('elapsed time: where the track starts plus how far into it', () => {
  const timeline = new AlbumTimeline(TRACKS);
  assert.equal(timeline.elapsedSeconds(['a'], 0), 0);
  assert.equal(timeline.elapsedSeconds(['a'], 2500), 2.5);
  assert.equal(timeline.elapsedSeconds(['b'], 1000), 101);
  assert.equal(timeline.elapsedSeconds(['c'], 0), 150.5);
});

test('a relinked track counts by the album\'s own URI', () => {
  const timeline = new AlbumTimeline(TRACKS);
  assert.equal(timeline.elapsedSeconds(['elsewhere', 'b'], 0), 100);
});

test('a track not on the album has no elapsed time', () => {
  const timeline = new AlbumTimeline(TRACKS);
  assert.equal(timeline.elapsedSeconds(['z'], 1000), null);
  assert.equal(timeline.elapsedSeconds([], 0), null);
  assert.equal(timeline.elapsedSeconds('a', 0), null);
});

test('elapsed time stays within the album; a bad position counts as the track\'s start', () => {
  const timeline = new AlbumTimeline(TRACKS);
  assert.equal(timeline.elapsedSeconds(['c'], 999999), 350.5);
  assert.equal(timeline.elapsedSeconds(['b'], -5000), 100);
  assert.equal(timeline.elapsedSeconds(['b'], NaN), 100);
  assert.equal(timeline.elapsedSeconds(['b'], undefined), 100);
});

test('a track listed twice starts where it first comes', () => {
  const timeline = new AlbumTimeline([{ uri: 'a', seconds: 10 }, { uri: 'b', seconds: 10 }, { uri: 'a', seconds: 10 }]);
  assert.equal(timeline.elapsedSeconds(['a'], 0), 0);
  assert.equal(timeline.totalSeconds, 30);
});

test('a bad timeline is never made; the value is frozen', () => {
  assert.throws(() => new AlbumTimeline('a'), TypeError);
  assert.throws(() => new AlbumTimeline([{ uri: '', seconds: 1 }]), TypeError);
  assert.throws(() => new AlbumTimeline([{ uri: 'a' }]), TypeError);
  assert.throws(() => new AlbumTimeline([{ uri: 'a', seconds: -1 }]), TypeError);
  assert.throws(() => new AlbumTimeline([null]), TypeError);
  assert.ok(Object.isFrozen(new AlbumTimeline(TRACKS)));
});
