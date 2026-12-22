/**
 * Tests for OtherAlbumsFinder, through its public interface, with the real RecordKeeper and
 * OtherAlbumsDealer and a fake Spotify.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
globalThis.Album = require('../js/album.js');
globalThis.OtherAlbumsDealer = require('../js/other-albums-dealer.js');
const RecordKeeper = require('../js/record-keeper.js');
const OtherAlbumsFinder = require('../js/other-albums-finder.js');

const ID = (prefix, n) => `${prefix}${String(n).padStart(22 - prefix.length, '0')}`;
const WAITS = ID('waits', 0);
const BVSC = ID('bvsc', 0);

/** A Spotify album item. */
function item(prefix, n, artistId, year) {
  return { id: ID(prefix, n), name: `${prefix} album ${n}`, artists: [{ name: prefix, id: artistId }], release_date: `${year}-01-01` };
}

/** A fake Spotify with two artists' discographies; counts what is asked. */
function makeApi() {
  const asked = { album: 0, artistAlbums: [] };
  const discographies = {
    [WAITS]: [1, 2, 3, 4].map((n) => item('waits', n, WAITS, 1980 + n)),
    [BVSC]: [1, 2, 3].map((n) => item('bvsc', n, BVSC, 1990 + n)),
  };
  return {
    asked,
    getAlbum: async (id) => { asked.album += 1; return id.startsWith('waits') ? { artists: [{ id: WAITS }] } : null; },
    searchArtistAlbums: async (artistId, artistName, maxCount) => {
      asked.artistAlbums.push(artistId);
      asked.artistName = artistName;
      asked.maxCount = maxCount;
      return discographies[artistId] || [];
    },
  };
}

class FakeStorage {
  constructor() { this.map = new Map(); }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { this.map.set(key, String(value)); }
}

function makeFinder({ count = 4, random = () => 0.999999 } = {}) {
  const api = makeApi();
  const records = new RecordKeeper({ storage: new FakeStorage(), recentCount: 12, throwbackCount: 20 });
  const finder = new OtherAlbumsFinder({ api, records, count, albumsPerArtist: 30, random });
  return { finder, api, records };
}

const play = (records, prefix, n, artistId) => records.add(Album.fromSpotify(item(prefix, n, artistId, 2000)));
const names = (albums) => albums.map((a) => a.name);

test('no recents, no row, and nothing asked of Spotify', async () => {
  const { finder, api } = makeFinder();
  assert.deepEqual(await finder.find(), []);
  assert.deepEqual(api.asked.artistAlbums, []);
});

test('one artist played: the row is their other albums', async () => {
  const { finder, records } = makeFinder();
  play(records, 'waits', 2, WAITS);
  assert.deepEqual(names(await finder.find()), ['waits album 1', 'waits album 3', 'waits album 4']);
});

test('two artists: the newest artist first, each sitting together', async () => {
  const { finder, records } = makeFinder();
  play(records, 'waits', 1, WAITS);
  play(records, 'bvsc', 1, BVSC);
  assert.deepEqual(names(await finder.find()), ['bvsc album 2', 'bvsc album 3', 'waits album 2', 'waits album 3']);
});

test('each artist\'s albums are asked for once per visit, as many as set', async () => {
  const { finder, api, records } = makeFinder();
  play(records, 'waits', 1, WAITS);
  await finder.find();
  await finder.find();
  assert.deepEqual(api.asked.artistAlbums, [WAITS]);
  assert.equal(api.asked.maxCount, 30);
});

test('an album stored without its artist ID has it looked up once, and saved', async () => {
  const { finder, api, records } = makeFinder();
  records.add(new Album({ id: ID('waits', 1), name: 'waits album 1', artist: 'waits' }));
  assert.deepEqual(names(await finder.find()), ['waits album 2', 'waits album 3', 'waits album 4']);
  assert.equal(records.recents()[0].artistId, WAITS);
  await finder.find();
  assert.equal(api.asked.album, 1);
});

test('an album whose artist cannot be found is passed over', async () => {
  const { finder, records } = makeFinder();
  records.add(new Album({ id: ID('mystery', 1), name: 'mystery', artist: '?' }));
  assert.deepEqual(await finder.find(), []);
});

test('only as many artists as the row has places are asked for', async () => {
  const { finder, api, records } = makeFinder({ count: 1 });
  play(records, 'waits', 1, WAITS);
  play(records, 'bvsc', 1, BVSC);
  assert.deepEqual(names(await finder.find()), ['bvsc album 2']);
  assert.deepEqual(api.asked.artistAlbums, [BVSC]);
});

test('a bad row size falls back to a row of 8, with a warning', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const api = {
    getAlbum: async () => null,
    searchArtistAlbums: async () => Array.from({ length: 12 }, (_, n) => item('waits', n + 10, WAITS, 1970 + n)),
  };
  const records = new RecordKeeper({ storage: new FakeStorage(), recentCount: 12, throwbackCount: 20 });
  play(records, 'waits', 1, WAITS);
  const finder = new OtherAlbumsFinder({ api, records, count: 0, albumsPerArtist: 30 });
  assert.equal((await finder.find()).length, 8);
  assert.equal(warn.mock.callCount(), 1);
});

test('a bad albums-per-artist count falls back to 30, with a warning', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const api = makeApi();
  const records = new RecordKeeper({ storage: new FakeStorage(), recentCount: 12, throwbackCount: 20 });
  play(records, 'waits', 1, WAITS);
  await new OtherAlbumsFinder({ api, records, count: 4, albumsPerArtist: 'lots' }).find();
  assert.equal(api.asked.maxCount, 30);
  assert.equal(warn.mock.callCount(), 1);
});

test('an album played from the row is replaced by that artist\'s next; the rest stay', async () => {
  const { finder, records } = makeFinder({ count: 2 });
  play(records, 'waits', 1, WAITS);
  assert.deepEqual(names(await finder.find()), ['waits album 2', 'waits album 3']);
  play(records, 'waits', 2, WAITS);
  assert.deepEqual(names(await finder.find()), ['waits album 4', 'waits album 3']);
});

test('the row is dealt once: an artist played since joins only at the next visit', async () => {
  const { finder, api, records } = makeFinder({ count: 2 });
  play(records, 'waits', 1, WAITS);
  const first = names(await finder.find());
  play(records, 'bvsc', 1, BVSC);
  assert.deepEqual(names(await finder.find()), first);
  assert.deepEqual(api.asked.artistAlbums, [WAITS]);
});

test('finds asked at once run in turn, so the row has one history', async () => {
  const { finder, records } = makeFinder({ count: 2 });
  play(records, 'waits', 1, WAITS);
  const [first, second] = await Promise.all([finder.find(), finder.find()]);
  assert.deepEqual(names(second), names(first));
});

test('the artist is searched by name', async () => {
  const { finder, api, records } = makeFinder();
  play(records, 'waits', 1, WAITS);
  await finder.find();
  assert.equal(api.asked.artistName, 'waits');
});

test('each artist\'s albums are shuffled once per visit, so the row does not reshuffle', async () => {
  const draws = [0, 0.5, 0.999999, 0.2, 0.7, 0.1, 0.9, 0.4];
  let next = 0;
  const { finder, records } = makeFinder({ count: 2, random: () => draws[(next++) % draws.length] });
  play(records, 'waits', 1, WAITS);
  const first = names(await finder.find());
  assert.deepEqual(names(await finder.find()), first);
  assert.notDeepEqual(first, ['waits album 2', 'waits album 3']);   // the shuffle did reorder
});

test('a find asked while another runs waits for it, then refills', async () => {
  const { finder, records } = makeFinder({ count: 2 });
  play(records, 'waits', 1, WAITS);
  const first = finder.find();
  await Promise.resolve();
  await Promise.resolve();
  play(records, 'waits', 2, WAITS);
  const second = finder.find();
  assert.deepEqual(names(await first), ['waits album 2', 'waits album 3']);
  assert.deepEqual(names(await second), ['waits album 4', 'waits album 3']);
});

test('an artist played twice takes one place among the artists', async () => {
  const { finder, api, records } = makeFinder({ count: 2 });
  play(records, 'bvsc', 1, BVSC);
  play(records, 'waits', 1, WAITS);
  play(records, 'waits', 2, WAITS);
  await finder.find();
  assert.deepEqual(api.asked.artistAlbums, [WAITS, BVSC]);
});

test('the row handed out is a copy', async () => {
  const { finder, records } = makeFinder({ count: 2 });
  play(records, 'waits', 1, WAITS);
  const first = await finder.find();
  const dealt = names(first);
  first.reverse();
  assert.deepEqual(names(await finder.find()), dealt);
});
