/**
 * Tests for SideDivider, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const SideDivider = require('../js/side-divider.js');

const divider = new SideDivider({ longestAverageMinutes: 27 });
const songsOf = (lengths) => lengths.map((seconds, i) => ({ name: `${i + 1}`, seconds }));
/** How many songs each side gets. */
const counts = (lengths, by = divider) => by.divide(songsOf(lengths)).map((side) => side.length);

test('a double album is cut where its records were (Out of the Blue)', () => {
  const lengths = [229, 248, 229, 233, 242, 271, 233, 81, 280, 261, 308, 254, 303, 207, 306, 263, 281];
  assert.deepEqual(counts(lengths), [4, 5, 4, 4]);
});

test('a single LP is two sides, as even as they can be, with every song in order', () => {
  const songs = songsOf([214, 214, 207, 182, 184, 231, 171, 244, 262, 255]);   // Blue
  const sides = divider.divide(songs);
  assert.deepEqual(sides.map((side) => side.length), [5, 5]);
  assert.deepEqual(sides.flat(), songs);
});

test('a second record comes only when the average side would be too long', () => {
  assert.equal(counts(Array(18).fill(180)).length, 2);              // 54 minutes: 27 a side
  assert.equal(counts([...Array(17).fill(180), 181]).length, 4);
  assert.equal(counts(Array(18).fill(180), new SideDivider({ longestAverageMinutes: 20 })).length, 4);
  assert.equal(counts(Array(40).fill(180)).length, 6);              // 120 minutes: three records
});

test('no side is ever empty: few songs mean few sides', () => {
  assert.deepEqual(counts([]), []);
  assert.deepEqual(counts([2400]), [1]);
  assert.deepEqual(counts([3000, 3000]), [1, 1]);
  assert.deepEqual(counts([3000, 3000, 3000]).length, 2);
  assert.equal(counts([0, 0, 0]).length, 2);   // lengths not known: still a record with two sides
  assert.deepEqual(counts([5000, 1, 1, 1]), [1, 1, 1, 1]);
});

test('when two breaks are equally even, the earlier one is taken', () => {
  assert.deepEqual(counts([100, 100, 100]), [1, 2]);
});

test('the songs given are left as they were', () => {
  const songs = Object.freeze(songsOf([100, 100]));
  divider.divide(songs)[0].push('x');
  assert.equal(songs.length, 2);
  const one = songsOf([100]);
  divider.divide(one)[0].push('x');
  assert.equal(one.length, 1);
});

test('a bad length of side is refused', () => {
  for (const bad of [0, -1, NaN, '27', undefined]) {
    assert.throws(() => new SideDivider({ longestAverageMinutes: bad }), TypeError);
  }
});
