/**
 * Tests for SearchKeeper, through its public interface, with a plain stand-in for storage.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
globalThis.Album = require('../js/album.js');
const SearchKeeper = require('../js/search-keeper.js');

/** A Storage-like map; can be made to fail. */
class FakeStorage {
  constructor(entries = {}) { this.map = new Map(Object.entries(entries)); this.fail = false; }
  getItem(key) { if (this.fail) { throw new Error('blocked'); } return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { if (this.fail) { throw new Error('blocked'); } this.map.set(key, String(value)); }
}

let serial = 0;
/** An album with a made-up ID. */
function album(name) {
  serial += 1;
  return new Album({ id: `id${String(serial).padStart(20, '0')}`, name });
}

const queries = (keeper) => keeper.searches().map((s) => s.query);

test('searches are kept newest first, up to the count', () => {
  const keeper = new SearchKeeper({ storage: new FakeStorage(), count: 2 });
  keeper.add('waits', [album('Rain Dogs')]);
  keeper.add('chicago', [album('Chicago IX')]);
  keeper.add('bvsc', [album('Buena Vista Social Club')]);
  assert.deepEqual(queries(keeper), ['bvsc', 'chicago']);
});

test('the same words again, in any capitals, move to the top with the new results', () => {
  const keeper = new SearchKeeper({ storage: new FakeStorage(), count: 4 });
  keeper.add('Tom Waits', [album('Rain Dogs')]);
  keeper.add('chicago', [album('Chicago IX')]);
  keeper.add(' tom waits ', [album('Mule Variations')]);
  assert.deepEqual(queries(keeper), ['tom waits', 'chicago']);
  assert.deepEqual(keeper.searches()[0].albums.map((a) => a.name), ['Mule Variations']);
});

test('a search that found nothing is not kept, and does not push one out', () => {
  const keeper = new SearchKeeper({ storage: new FakeStorage(), count: 1 });
  keeper.add('waits', [album('Rain Dogs')]);
  keeper.add('zzzz', []);
  assert.deepEqual(queries(keeper), ['waits']);
});

test('searches are saved and read back on the next visit', () => {
  const storage = new FakeStorage();
  new SearchKeeper({ storage, count: 4 }).add('waits', [album('Rain Dogs')]);
  const later = new SearchKeeper({ storage, count: 4 });
  assert.deepEqual(queries(later), ['waits']);
  assert.ok(later.searches()[0].albums[0] instanceof Album);
  assert.equal(later.searches()[0].albums[0].name, 'Rain Dogs');
});

test('a lower count on the next visit keeps only the newest', () => {
  const storage = new FakeStorage();
  const keeper = new SearchKeeper({ storage, count: 4 });
  keeper.add('a', [album('A')]);
  keeper.add('b', [album('B')]);
  assert.deepEqual(queries(new SearchKeeper({ storage, count: 1 })), ['b']);
});

test('searches() gives copies', () => {
  const keeper = new SearchKeeper({ storage: new FakeStorage(), count: 4 });
  keeper.add('waits', [album('Rain Dogs')]);
  keeper.searches()[0].albums.length = 0;
  keeper.searches().length = 0;
  assert.equal(keeper.searches()[0].albums.length, 1);
});

test('bad searches and non-albums are ignored, with a warning for a bad search', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const keeper = new SearchKeeper({ storage: new FakeStorage(), count: 4 });
  keeper.add('', [album('A')]);
  keeper.add('   ', [album('A')]);
  keeper.add(null, [album('A')]);
  keeper.add('waits', 'Rain Dogs');
  assert.equal(warn.mock.callCount(), 4);
  keeper.add('waits', [{ name: 'not an album' }, album('Rain Dogs')]);
  assert.deepEqual(keeper.searches()[0].albums.map((a) => a.name), ['Rain Dogs']);
});

test('an unreadable store starts empty with a warning; unreadable entries are skipped', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  assert.deepEqual(new SearchKeeper({ storage: new FakeStorage({ savedSearches: '{oops' }), count: 4 }).searches(), []);
  assert.equal(warn.mock.callCount(), 1);
  const good = album('Rain Dogs').toStored();
  const entries = [
    { query: 'waits', albums: [good, { id: 'bad' }] },
    { query: '', albums: [good] },
    { query: 'none', albums: [{ id: 'bad' }] },
    { query: 'odd', albums: 'x' },
    null,
  ];
  const keeper = new SearchKeeper({ storage: new FakeStorage({ savedSearches: JSON.stringify(entries) }), count: 4 });
  assert.deepEqual(queries(keeper), ['waits']);
  assert.equal(keeper.searches()[0].albums.length, 1);
});

test('storage that fails to save warns and keeps the searches for this visit', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const storage = new FakeStorage();
  const keeper = new SearchKeeper({ storage, count: 4 });
  storage.fail = true;
  keeper.add('waits', [album('Rain Dogs')]);
  assert.deepEqual(queries(keeper), ['waits']);
  assert.equal(warn.mock.callCount(), 1);
});

test('a bad count falls back to 4, with a warning', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const keeper = new SearchKeeper({ storage: new FakeStorage(), count: 'lots' });
  ['a', 'b', 'c', 'd', 'e'].forEach((q) => keeper.add(q, [album(q)]));
  assert.equal(keeper.searches().length, 4);
  assert.equal(warn.mock.callCount(), 1);
});
