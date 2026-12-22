/**
 * Tests for OtherAlbumsDealer, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const Album = require('../js/album.js');
const OtherAlbumsDealer = require('../js/other-albums-dealer.js');

let serial = 0;
/** An album with a made-up ID. */
function album(name, year = '') {
  serial += 1;
  return new Album({ id: `id${String(serial).padStart(20, '0')}`, name, year });
}

const names = (albums) => albums.map((a) => a.name);

test('one artist: the row is that artist\'s unheard albums, oldest first', () => {
  const waits = [album('Bone Machine', '1992'), album('Rain Dogs', '1985'), album('Mule Variations', '1999')];
  const row = OtherAlbumsDealer.deal({ artistAlbums: [waits], heard: [album('Rain Dogs')], count: 8 });
  assert.deepEqual(names(row), ['Bone Machine', 'Mule Variations']);
});

test('two artists alternate in the deal, then sit together, newest artist first', () => {
  const a = [album('A1', '2001'), album('A2', '2002'), album('A3', '2003')];
  const b = [album('B1', '1991'), album('B2', '1992'), album('B3', '1993')];
  const row = OtherAlbumsDealer.deal({ artistAlbums: [a, b], heard: [], count: 4 });
  assert.deepEqual(names(row), ['A1', 'A2', 'B1', 'B2']);
});

test('an artist who runs out leaves the rest of the row to the others', () => {
  const a = [album('A1')];
  const b = [album('B1'), album('B2'), album('B3')];
  const row = OtherAlbumsDealer.deal({ artistAlbums: [a, b], heard: [], count: 4 });
  assert.deepEqual(names(row), ['A1', 'B1', 'B2', 'B3']);
});

test('more artists than slots: the newest artists get one each', () => {
  const artists = ['A', 'B', 'C', 'D'].map((l) => [album(`${l}1`), album(`${l}2`)]);
  const row = OtherAlbumsDealer.deal({ artistAlbums: artists, heard: [], count: 3 });
  assert.deepEqual(names(row), ['A1', 'B1', 'C1']);
});

test('the row is never longer than its count, and empty when nothing is unheard', () => {
  const a = [album('A1'), album('A2')];
  assert.equal(OtherAlbumsDealer.deal({ artistAlbums: [a], heard: [], count: 1 }).length, 1);
  assert.deepEqual(OtherAlbumsDealer.deal({ artistAlbums: [a], heard: a, count: 5 }), []);
  assert.deepEqual(OtherAlbumsDealer.deal({ artistAlbums: [], heard: [], count: 5 }), []);
  assert.deepEqual(OtherAlbumsDealer.deal({ artistAlbums: [a], heard: [], count: 0 }), []);
});

test('editions of a heard album, and repeated editions, are left out', () => {
  const a = [
    album('Rain Dogs (2023 Remaster)'), album('Rain Dogs [Deluxe]'), album('Swordfishtrombones - Remastered'),
    album('Swordfishtrombones (Remastered)'), album('Bone Machine'),
  ];
  const row = OtherAlbumsDealer.deal({ artistAlbums: [a], heard: [album('Rain Dogs')], count: 8 });
  assert.deepEqual(names(row), ['Swordfishtrombones - Remastered', 'Bone Machine']);
});

test('albums without a year go after dated ones', () => {
  const a = [album('Undated'), album('Later', '2000'), album('Earlier', '1990')];
  const row = OtherAlbumsDealer.deal({ artistAlbums: [a], heard: [], count: 3 });
  assert.deepEqual(names(row), ['Earlier', 'Later', 'Undated']);
});

test('each artist\'s albums are dealt from the top of the pile, and the pile is left alone', () => {
  const a = [album('A3', '2003'), album('A1', '2001'), album('A2', '2002')];
  assert.deepEqual(names(OtherAlbumsDealer.deal({ artistAlbums: [a], heard: [], count: 1 })), ['A3']);
  assert.deepEqual(names(a), ['A3', 'A1', 'A2']);
});

test('shuffle gives a reordered copy and leaves the original alone', () => {
  const a = [album('A1'), album('A2'), album('A3')];
  assert.deepEqual(names(OtherAlbumsDealer.shuffle(a, () => 0.999999)), ['A1', 'A2', 'A3']);
  assert.deepEqual(names(OtherAlbumsDealer.shuffle(a, () => 0)), ['A2', 'A3', 'A1']);
  assert.deepEqual(names(a), ['A1', 'A2', 'A3']);
});

test('titleKey drops edition endings, and keeps a title that is all ending', () => {
  assert.equal(OtherAlbumsDealer.titleKey('Rain Dogs (2023 Remaster)'), 'rain dogs');
  assert.equal(OtherAlbumsDealer.titleKey('Rain Dogs [Deluxe] (Remastered)'), 'rain dogs');
  assert.equal(OtherAlbumsDealer.titleKey('Blue Valentine - Remastered'), 'blue valentine');
  assert.equal(OtherAlbumsDealer.titleKey('Spider-Man'), 'spider-man');
  assert.equal(OtherAlbumsDealer.titleKey('(What\'s the Story) Morning Glory?'), '(what\'s the story) morning glory?');
  assert.equal(OtherAlbumsDealer.titleKey('(Untitled)'), '(untitled)');
});

/** An album by an artist, for refill. */
function by(artistId, name, year = '2000') {
  serial += 1;
  return new Album({ id: `id${String(serial).padStart(20, '0')}`, name, year, artistId: artistId.repeat(22) });
}

test('refill swaps a played album, in its place, for that artist\'s next; nothing else moves', () => {
  const a = [by('a', 'A1'), by('a', 'A2'), by('a', 'A3')];
  const b = [by('b', 'B1'), by('b', 'B2')];
  const row = [a[0], b[0], a[1]];
  assert.deepEqual(names(OtherAlbumsDealer.refill({ row, artistAlbums: [a, b], heard: [] })), ['A1', 'B1', 'A2']);
  assert.deepEqual(names(OtherAlbumsDealer.refill({ row, artistAlbums: [a, b], heard: [by('a', 'A1')] })), ['A3', 'B1', 'A2']);
});

test('refill: an artist with none left hands the place to the first artist who has; else it goes', () => {
  const a = [by('a', 'A1')];
  const b = [by('b', 'B1'), by('b', 'B2')];
  const row = [a[0], b[0]];
  assert.deepEqual(names(OtherAlbumsDealer.refill({ row, artistAlbums: [a, b], heard: [by('a', 'A1')] })), ['B2', 'B1']);
  const heard = [by('a', 'A1'), by('b', 'B2')];
  assert.deepEqual(names(OtherAlbumsDealer.refill({ row, artistAlbums: [a, b], heard })), ['B1']);
});

test('refill: two played at once get different albums', () => {
  const a = [by('a', 'A1'), by('a', 'A2'), by('a', 'A3'), by('a', 'A4')];
  const row = [a[0], a[1]];
  const heard = [by('a', 'A1'), by('a', 'A2')];
  assert.deepEqual(names(OtherAlbumsDealer.refill({ row, artistAlbums: [a], heard })), ['A3', 'A4']);
});

test('refill: a played album from a later artist is swapped for that artist\'s next, not the first artist\'s', () => {
  const a = [by('a', 'A1'), by('a', 'A2')];
  const b = [by('b', 'B1'), by('b', 'B2')];
  const row = [a[0], b[0]];
  assert.deepEqual(names(OtherAlbumsDealer.refill({ row, artistAlbums: [a, b], heard: [by('b', 'B1')] })), ['A1', 'B2']);
});

test('refill never puts one title in the row twice, even across artists', () => {
  const a = [by('a', 'A1'), by('a', 'Same')];
  const b = [by('b', 'B1'), by('b', 'Same')];
  const row = [a[0], b[0]];
  const heard = [by('a', 'A1'), by('b', 'B1')];
  assert.deepEqual(names(OtherAlbumsDealer.refill({ row, artistAlbums: [a, b], heard })), ['Same']);
});

test('refill leaves the piles it is given alone', () => {
  const a = [by('a', 'A1'), by('a', 'A2'), by('a', 'A3')];
  OtherAlbumsDealer.refill({ row: [a[0]], artistAlbums: [a], heard: [by('a', 'A1')] });
  assert.deepEqual(names(a), ['A1', 'A2', 'A3']);
});
