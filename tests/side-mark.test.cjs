/**
 * Tests for SideMark, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
const SideMark = require('../js/side-mark.js');

const PIECE = { text: 'Side {side}', atPx: [-10, 4], sizePx: 12, weight: 500, font: 'Futura', ink: '#5d2a00' };
const written = (numbering, sides) => {
  const mark = new SideMark({ numbering, pieces: [PIECE] });
  return sides.map((side) => mark.printed(side)[0].text.replace('Side ', '')).join(' ');
};

test('each label counts its sides its own way', () => {
  assert.equal(written('1', [1, 2, 12]), '1 2 12');
  assert.equal(written('A', [1, 2, 26]), 'A B Z');
  assert.equal(written('I', [1, 2, 3, 4, 5, 6, 9, 10, 14, 20]), 'I II III IV V VI IX X XIV XX');
  assert.equal(written('One', [1, 2, 10, 11]), 'One Two Ten 11');
});

test('the pieces to print: the side written in wherever it goes, the rest as set', () => {
  const mark = new SideMark({ numbering: '1', pieces: [{ ...PIECE, text: 'Side' }, { ...PIECE, text: '{side}/{side}', italic: true, align: 'left' }] });
  assert.deepEqual(mark.printed(2), [
    { ...PIECE, text: 'Side', italic: false, align: 'middle' },
    { ...PIECE, text: '2/2', italic: true, align: 'left' },
  ]);
  assert.deepEqual(new SideMark({ numbering: '1', pieces: [] }).printed(1), []);
});

test('a mark is a frozen copy', () => {
  const piece = { ...PIECE, atPx: [1, 2] };
  const mark = new SideMark({ numbering: '1', pieces: [piece] });
  piece.atPx[0] = 99;
  assert.deepEqual(mark.pieces[0].atPx, [1, 2]);
  assert.ok([mark, mark.pieces, mark.pieces[0], mark.pieces[0].atPx].every(Object.isFrozen));
});

test('a side that can\'t be is printed as the first, with a warning', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  assert.equal(written('A', [0, 27, 1.5, undefined]), 'A A A A');
  assert.equal(warn.mock.callCount(), 4);
});

test('a bad mark is refused, naming what is wrong', () => {
  const make = (numbering, pieces) => () => new SideMark({ numbering, pieces, name: 'label 3' });
  for (const bad of ['B', '', undefined, 'toString']) {
    assert.throws(make(bad, []), /label 3 sideNumbering/);
  }
  assert.throws(make('1', undefined), /label 3 sideMark/);
  assert.throws(make('1', [PIECE, null]), /label 3 sideMark\[1\]/);
  const wrong = {
    text: '', atPx: [1], sizePx: 0, weight: 50, font: '', ink: 'red', italic: 'yes', align: 'right',
  };
  for (const [key, value] of Object.entries(wrong)) {
    assert.throws(make('1', [{ ...PIECE, [key]: value }]), new RegExp(`label 3 sideMark\\[0\\]\\.${key}`), key);
  }
  for (const [key, value] of [['atPx', [-553, 0]], ['atPx', [0, 553]], ['sizePx', 201], ['weight', 901]]) {
    assert.throws(make('1', [{ ...PIECE, [key]: value }]), TypeError, key);
  }
});
