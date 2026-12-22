/**
 * Tests for BrowsePanel's rule for the saved searches' rows (rowsOf), which needs no page.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
const BrowsePanel = require('../js/browse-panel.js');

/** A stand-in album: only its ID matters here. */
const album = (id) => ({ id });
const search = (query, ...ids) => ({ query, albums: ids.map(album) });
const ids = (rows) => rows.map((row) => row.map((a) => a.id));

test('each row holds its search\'s first albums, at most perRow, in the search\'s order', () => {
  const rows = BrowsePanel.rowsOf([search('a', 1, 2, 3, 4), search('b', 5, 6)], 3);
  assert.deepEqual(ids(rows), [[1, 2, 3], [5, 6]]);
});

test('an album shows once: a row skips albums shown above it and takes its next ones instead', () => {
  const rows = BrowsePanel.rowsOf([search('a', 1, 2, 3), search('b', 1, 4, 2, 5, 6), search('c', 4, 7)], 3);
  assert.deepEqual(ids(rows), [[1, 2, 3], [4, 5, 6], [7]]);
});

test('an album past a row\'s end does not stop a later row showing it', () => {
  const rows = BrowsePanel.rowsOf([search('a', 1, 2, 3), search('b', 3, 4)], 2);
  assert.deepEqual(ids(rows), [[1, 2], [3, 4]]);
});

test('a search with nothing left to show has no row', () => {
  assert.deepEqual(ids(BrowsePanel.rowsOf([search('a', 1, 2), search('b', 2, 1), search('c', 3)], 5)), [[1, 2], [3]]);
  assert.deepEqual(BrowsePanel.rowsOf([], 5), []);
});
