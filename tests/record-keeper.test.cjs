/**
 * Tests for RecordKeeper, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
globalThis.Album = require('../js/album.js');
const RecordKeeper = require('../js/record-keeper.js');

/** A Storage-like map. */
class FakeStorage {
  constructor(entries = {}) { this.map = new Map(Object.entries(entries)); this.failWrites = false; }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { if (this.failWrites) { throw new Error('full'); } this.map.set(key, String(value)); }
}

/** An album with a made-up ID from a letter. */
function album(letter) {
  return new Album({ id: letter.repeat(22), name: `Album ${letter}` });
}

const ids = (albums) => albums.map((a) => a.id[0]).join('');

function makeKeeper({ storage = new FakeStorage(), recentCount = 3, throwbackCount = 2 } = {}) {
  return { keeper: new RecordKeeper({ storage, recentCount, throwbackCount }), storage };
}

test('new listeners start with empty lists', () => {
  const { keeper } = makeKeeper();
  assert.deepEqual(keeper.recents(), []);
  assert.deepEqual(keeper.throwbacks(), []);
});

test('playing puts the album at the top of the recents', () => {
  const { keeper } = makeKeeper();
  keeper.add(album('a'));
  keeper.add(album('b'));
  assert.equal(ids(keeper.recents()), 'ba');
});

test('playing a recent again moves it to the top, not twice', () => {
  const { keeper } = makeKeeper();
  ['a', 'b', 'c'].forEach((l) => keeper.add(album(l)));
  keeper.add(album('a'));
  assert.equal(ids(keeper.recents()), 'acb');
  assert.equal(ids(keeper.throwbacks()), '');
  keeper.add(album('c'));
  assert.equal(ids(keeper.recents()), 'cab');
});

test('lists saved by earlier versions with an album in both are mended as albums move', () => {
  const stored = (letters) => JSON.stringify([...letters].map((l) => album(l).toStored()));
  const storage = new FakeStorage({ recents: stored('abc'), throwbacks: stored('c') });
  const { keeper } = makeKeeper({ storage });
  keeper.add(album('d'));
  assert.equal(ids(keeper.recents()), 'dab');
  assert.equal(ids(keeper.throwbacks()), 'c');
});

test('albums pushed off the recents become the newest throwbacks, up to their limit', () => {
  const { keeper } = makeKeeper();
  ['a', 'b', 'c', 'd'].forEach((l) => keeper.add(album(l)));
  assert.equal(ids(keeper.recents()), 'dcb');
  assert.equal(ids(keeper.throwbacks()), 'a');
  keeper.add(album('e'));
  keeper.add(album('f'));
  assert.equal(ids(keeper.recents()), 'fed');
  assert.equal(ids(keeper.throwbacks()), 'cb');
});

test('an album is never in both lists', () => {
  const { keeper } = makeKeeper();
  ['a', 'b', 'c', 'd'].forEach((l) => keeper.add(album(l)));
  keeper.add(album('a'));
  assert.equal(ids(keeper.recents()), 'adc');
  assert.equal(ids(keeper.throwbacks()), 'b');
});

test('the lists are saved and load again in a new keeper', () => {
  const { keeper, storage } = makeKeeper();
  ['a', 'b', 'c', 'd'].forEach((l) => keeper.add(album(l)));
  const again = new RecordKeeper({ storage, recentCount: 3, throwbackCount: 2 });
  assert.equal(ids(again.recents()), 'dcb');
  assert.equal(ids(again.throwbacks()), 'a');
  assert.deepEqual(JSON.parse(storage.getItem('recents'))[0], album('d').toStored());
});

test('lists handed out are copies', () => {
  const { keeper } = makeKeeper();
  keeper.add(album('a'));
  keeper.recents().push(album('z'));
  assert.equal(ids(keeper.recents()), 'a');
});

test('unreadable saved lists start empty with a warning; bad entries are skipped', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const storage = new FakeStorage({
    recents: '{not json',
    throwbacks: JSON.stringify([album('a').toStored(), { id: 'bad' }, 5]),
  });
  const { keeper } = makeKeeper({ storage });
  assert.deepEqual(keeper.recents(), []);
  assert.equal(ids(keeper.throwbacks()), 'a');
  assert.equal(warn.mock.callCount(), 1);
});

test('a failed save warns and keeps the lists in memory', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { keeper, storage } = makeKeeper();
  storage.failWrites = true;
  keeper.add(album('a'));
  assert.equal(ids(keeper.recents()), 'a');
  assert.equal(warn.mock.callCount(), 3);   // the recents, the throwbacks, the play counts
});

test('adding something that is not an album is ignored with a warning', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { keeper } = makeKeeper();
  keeper.add({ id: 'a'.repeat(22), name: 'x' });
  assert.deepEqual(keeper.recents(), []);
  assert.equal(warn.mock.callCount(), 1);
});

test('bad list sizes fall back with a warning', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const keeper = new RecordKeeper({ storage: new FakeStorage(), recentCount: 0, throwbackCount: -1 });
  for (let i = 0; i < 14; i += 1) { keeper.add(album(String.fromCharCode(97 + i))); }
  assert.equal(keeper.recents().length, 12);
  assert.equal(keeper.throwbacks().length, 2);
  assert.equal(warn.mock.callCount(), 2);
});

test('each play is counted, and the counts are saved', () => {
  const { keeper, storage } = makeKeeper();
  keeper.add(album('a'));
  keeper.add(album('b'));
  keeper.add(album('a'));
  assert.equal(keeper.playsOf('a'.repeat(22)), 2);
  assert.equal(keeper.playsOf('b'.repeat(22)), 1);
  assert.equal(keeper.playsOf('z'.repeat(22)), 0);
  const again = new RecordKeeper({ storage, recentCount: 3, throwbackCount: 2 });
  assert.equal(again.playsOf('a'.repeat(22)), 2);
});

test('jump back in: the throwbacks, most played first, newest first on a tie', () => {
  const { keeper } = makeKeeper({ recentCount: 1, throwbackCount: 5 });
  ['a', 'b', 'b', 'c', 'd', 'e'].forEach((l) => keeper.add(album(l)));
  // Recents: e. Throwbacks, newest first: d c b a. Plays: b 2, the rest 1.
  assert.equal(ids(keeper.throwbacks()), 'dcba');
  assert.equal(ids(keeper.jumpBackIn(10)), 'bdca');
  assert.equal(ids(keeper.jumpBackIn(2)), 'bd');
  assert.equal(ids(keeper.jumpBackIn(-1)), '');
});

test('unreadable or odd play counts are skipped', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const good = 'a'.repeat(22);
  const odd = new FakeStorage({ playCounts: JSON.stringify({ [good]: 3, short: 2, ['b'.repeat(22)]: -1, ['c'.repeat(22)]: 1.5 }) });
  assert.deepEqual([makeKeeper({ storage: odd }).keeper.playsOf(good)], [3]);
  assert.equal(makeKeeper({ storage: odd }).keeper.playsOf('b'.repeat(22)), 0);
  assert.equal(makeKeeper({ storage: odd }).keeper.playsOf('short'), 0);
  assert.equal(makeKeeper({ storage: new FakeStorage({ playCounts: '[1,2]' }) }).keeper.playsOf(good), 0);
  assert.equal(makeKeeper({ storage: new FakeStorage({ playCounts: '{bad' }) }).keeper.playsOf(good), 0);
  assert.equal(warn.mock.callCount(), 1);
});

test('update swaps in a newer copy of an album, in place, and saves it', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { keeper, storage } = makeKeeper();
  ['a', 'b', 'c', 'd'].forEach((l) => keeper.add(album(l)));
  const artist = 'x'.repeat(22);
  keeper.update(album('c').withArtistId(artist));
  keeper.update(album('a').withArtistId(artist));
  assert.equal(ids(keeper.recents()), 'dcb');
  assert.equal(keeper.recents()[1].artistId, artist);
  assert.equal(keeper.throwbacks()[0].artistId, artist);
  const again = new RecordKeeper({ storage, recentCount: 3, throwbackCount: 2 });
  assert.equal(again.recents()[1].artistId, artist);
  keeper.update({ id: 'c'.repeat(22) });
  assert.equal(warn.mock.callCount(), 1);
});
