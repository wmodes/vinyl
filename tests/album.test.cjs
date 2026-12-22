/**
 * Tests for Album, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const Album = require('../js/album.js');

const ID = '51CvLH7MxsLuFgTwVvzApx';

test('an album keeps its fields and is frozen', () => {
  const album = new Album({ id: ID, name: 'Rain Dogs', artist: 'Tom Waits', imageUrl: 'u', year: '1985' });
  assert.deepEqual({ ...album }, { id: ID, name: 'Rain Dogs', artist: 'Tom Waits', imageUrl: 'u', year: '1985' });
  assert.ok(Object.isFrozen(album));
});

test('a bad ID or a missing name is never made', () => {
  assert.throws(() => new Album({ id: 'short', name: 'x' }), TypeError);
  assert.throws(() => new Album({ id: `${ID}x`, name: 'x' }), TypeError);
  assert.throws(() => new Album({ id: 'a-b_c-d_e-f_g-h_i-j_kl', name: 'x' }), TypeError);
  assert.throws(() => new Album({ id: 42, name: 'x' }), TypeError);
  assert.throws(() => new Album({ id: ID, name: '  ' }), TypeError);
  assert.throws(() => new Album({ id: ID }), TypeError);
});

test('optional fields that are not text become empty', () => {
  const album = new Album({ id: ID, name: 'x', artist: 3, imageUrl: null, year: 1985 });
  assert.equal(album.artist, '');
  assert.equal(album.imageUrl, '');
  assert.equal(album.year, '');
});

test('fromSpotify reads a search result: first artist, first image, the year', () => {
  const album = Album.fromSpotify({
    id: ID, name: 'Rain Dogs', artists: [{ name: 'Tom Waits' }, { name: 'Other' }],
    images: [{ url: 'big' }, { url: 'small' }], release_date: '1985-09-30',
  });
  assert.deepEqual({ ...album }, { id: ID, name: 'Rain Dogs', artist: 'Tom Waits', imageUrl: 'big', year: '1985' });
});

test('fromSpotify copes with missing parts and refuses unusable items', () => {
  assert.deepEqual({ ...Album.fromSpotify({ id: ID, name: 'x' }) }, { id: ID, name: 'x', artist: '', imageUrl: '', year: '' });
  assert.equal(Album.fromSpotify(null), null);
  assert.equal(Album.fromSpotify('album'), null);
  assert.equal(Album.fromSpotify({ id: 'bad', name: 'x' }), null);
});

test('the stored form round-trips, with the field names earlier versions saved', () => {
  const album = new Album({ id: ID, name: 'x', artist: 'a', imageUrl: 'u', year: '1999' });
  const stored = album.toStored();
  assert.deepEqual(stored, { id: ID, name: 'x', artist: 'a', image: 'u', year: '1999' });
  assert.deepEqual({ ...Album.fromStored(stored) }, { ...album });
  assert.equal(Album.fromStored(null), null);
  assert.equal(Album.fromStored(7), null);
  assert.equal(Album.fromStored({ id: ID }), null);
});
