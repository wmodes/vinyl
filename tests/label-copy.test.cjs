/**
 * Tests for LabelCopy, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.Album = require('../js/album.js');
const LabelCopy = require('../js/label-copy.js');

const ALBUM = new Album({ id: '1vz94WpXDVYIEGja8cjFNa', name: 'Blue (chosen)', artist: 'Joni', year: '1970' });
const SPOTIFY = {
  name: 'Blue',
  artists: [{ name: 'Joni Mitchell' }],
  label: 'Reprise Records',
  release_date: '1971-06-22',
  tracks: { items: [
    { name: 'All I Want', duration_ms: 214000 },
    { name: 'My Old Man', duration_ms: 214000 },
    { name: 'Carey', duration_ms: 182000 },
    { name: 'River', duration_ms: 244000 },
  ] },
};

test('from Spotify: title, artist, company, year and songs with their lengths', () => {
  const copy = LabelCopy.fromSpotify(SPOTIFY, ALBUM);
  assert.equal(copy.id, ALBUM.id);
  assert.equal(copy.title, 'Blue');
  assert.equal(copy.artist, 'Joni Mitchell');
  assert.equal(copy.company, 'Reprise Records');
  assert.equal(copy.year, '1971');
  assert.deepEqual(copy.songs.map((s) => [s.name, s.seconds]), [['All I Want', 214], ['My Old Man', 214], ['Carey', 182], ['River', 244]]);
  assert.ok(Object.isFrozen(copy));
  assert.ok(Object.isFrozen(copy.songs));
  assert.ok(Object.isFrozen(copy.songs[0]));
});

test('with no reply, the chosen album fills in; no company, no songs', () => {
  const copy = LabelCopy.fromSpotify(null, ALBUM);
  assert.equal(copy.title, 'Blue (chosen)');
  assert.equal(copy.artist, 'Joni');
  assert.equal(copy.year, '1970');
  assert.equal(copy.company, '');
  assert.deepEqual(copy.songs, []);
});

test('blank or missing fields in the reply fall back to the chosen album', () => {
  const copy = LabelCopy.fromSpotify({ name: ' ', artists: [], release_date: 7, label: null }, ALBUM);
  assert.equal(copy.title, 'Blue (chosen)');
  assert.equal(copy.artist, 'Joni');
  assert.equal(copy.year, '1970');
  assert.equal(copy.company, '');
});

test('songs without a name or a length are left out', () => {
  const copy = LabelCopy.fromSpotify({ tracks: { items: [null, { name: 'a' }, { duration_ms: 1000 }, { name: 'b', duration_ms: 2000 }] } }, ALBUM);
  assert.deepEqual(copy.songs.map((s) => s.name), ['b']);
});

test('a bad copy is never made', () => {
  assert.throws(() => new LabelCopy({ id: '', title: 'x' }), TypeError);
  assert.throws(() => new LabelCopy({ id: 'a', title: ' ' }), TypeError);
  assert.throws(() => new LabelCopy({ id: 'a', title: 'x', songs: [{ name: 'a', seconds: -1 }] }), TypeError);
  assert.throws(() => new LabelCopy({ id: 'a', title: 'x', songs: [{ name: 'a' }] }), TypeError);
  assert.throws(() => new LabelCopy({ id: 'a', title: 'x', songs: 'none' }), TypeError);
});

test('side A: the songs whose middle is in the first half of the running time', () => {
  // 0-100, 100-200, 200-300, 300-400: middles 50, 150 are before 200; 250 is not.
  const copy = new LabelCopy({ id: 'a', title: 'x', songs: [100, 100, 100, 100].map((s, i) => ({ name: `s${i}`, seconds: s })) });
  assert.deepEqual(copy.sideA().map((s) => s.name), ['s0', 's1']);
  // A long song straddling the half goes to side A only if its middle comes first: here its
  // middle is at 60 of 120, not before the half, so it opens side B.
  const straddle = new LabelCopy({ id: 'a', title: 'x', songs: [{ name: 'short', seconds: 10 }, { name: 'long', seconds: 100 }, { name: 'end', seconds: 10 }] });
  assert.deepEqual(straddle.sideA().map((s) => s.name), ['short']);
  assert.deepEqual(new LabelCopy({ id: 'a', title: 'x' }).sideA(), []);
});

test('the catalog number: company initials and four digits that stay the same for an album', () => {
  const copy = LabelCopy.fromSpotify(SPOTIFY, ALBUM);
  assert.equal(copy.catalogNumber(), 'RR 1389');   // Joni Mitchell, Blue
  assert.equal(copy.catalogNumber(), LabelCopy.fromSpotify(SPOTIFY, ALBUM).catalogNumber());
  const otherEdition = LabelCopy.fromSpotify(SPOTIFY, new Album({ id: '0000000000000000000000', name: 'x' }));
  assert.equal(otherEdition.catalogNumber(), copy.catalogNumber());
  const otherAlbum = LabelCopy.fromSpotify({ ...SPOTIFY, name: 'Court and Spark' }, ALBUM);
  assert.notEqual(otherAlbum.catalogNumber(), copy.catalogNumber());
  assert.match(new LabelCopy({ id: 'a', title: 'x' }).catalogNumber(), /^LP \d{4}$/);
  assert.match(new LabelCopy({ id: 'a', title: 'x', company: 'Strata East Records Inc' }).catalogNumber(), /^SER \d{4}$/);
});

test('the album hash: from artist and title, capitals ignored, the same for every edition', () => {
  const hash = (fields) => new LabelCopy({ id: 'a', ...fields }).albumHash();
  assert.equal(hash({ artist: 'Joni Mitchell', title: 'Blue' }), 1294497389);
  assert.equal(hash({ artist: 'JONI MITCHELL', title: ' blue ' }), hash({ artist: 'Joni Mitchell', title: 'Blue' }));
  assert.equal(new LabelCopy({ id: 'b', artist: 'Joni Mitchell', title: 'Blue' }).albumHash(), hash({ artist: 'Joni Mitchell', title: 'Blue' }));
  assert.notEqual(hash({ artist: 'Blue', title: 'Joni Mitchell' }), hash({ artist: 'Joni Mitchell', title: 'Blue' }));
  assert.notEqual(hash({ artist: 'Joni Mitchell', title: 'Hejira' }), hash({ artist: 'Joni Mitchell', title: 'Blue' }));
  assert.equal(hash({ title: 'x' }), hash({ artist: '', title: 'X' }));
});

test('the copyright line names what is known', () => {
  assert.equal(LabelCopy.fromSpotify(SPOTIFY, ALBUM).copyright(), '℗ 1971 Reprise Records');
  assert.equal(new LabelCopy({ id: 'a', title: 'x', year: '1971' }).copyright(), '℗ 1971');
  assert.equal(new LabelCopy({ id: 'a', title: 'x' }).copyright(), '℗');
});
