/**
 * Tests for LabelStock, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
globalThis.SideMark = require('../js/side-mark.js');
const LabelCopy = require('../js/label-copy.js');
const LabelStock = require('../js/label-stock.js');

const PIECE = { text: 'SIDE {side}', atPx: [1, 2], sizePx: 12, weight: 500, font: 'Futura', ink: '#8f8380' };
const LABELS = [
  { image: 'a.png', topInk: '#ffffff', bottomInk: '#000000', sideNumbering: '1', sideMark: [] },
  { image: 'b.png', topInk: '#111111', bottomInk: '#111111', sideNumbering: 'A', sideMark: [PIECE] },
  { image: 'c.png', topInk: '#222222', bottomInk: '#222222', sideNumbering: 'I', sideMark: [] },
];
const copyOf = (artist, title) => new LabelCopy({ id: 'x', artist, title });

test('an album gets the label its hash picks, the same every time and for every edition', () => {
  const stock = new LabelStock({ labels: LABELS });
  const blue = copyOf('Joni Mitchell', 'Blue');
  const picked = stock.forCopy(blue);
  assert.equal(picked.image, LABELS[blue.albumHash() % 3].image);
  assert.equal(stock.forCopy(new LabelCopy({ id: 'y', artist: 'joni mitchell', title: 'BLUE' })), picked);
});

test('albums spread across all the labels', () => {
  const stock = new LabelStock({ labels: LABELS });
  const used = new Set();
  for (let i = 0; i < 30; i += 1) {
    used.add(stock.forCopy(copyOf('Artist', `Album ${i}`)).image);
  }
  assert.deepEqual([...used].sort(), ['a.png', 'b.png', 'c.png']);
});

test('the labels are copies, frozen, with both inks', () => {
  const labels = LABELS.map((l) => ({ ...l }));
  const stock = new LabelStock({ labels });
  labels[0].image = 'changed.png';
  const first = stock.forCopy({ albumHash: () => 0 });
  assert.equal(first.image, 'a.png');
  assert.equal(first.topInk, '#ffffff');
  assert.equal(first.bottomInk, '#000000');
  assert.ok(Object.isFrozen(first));
});

test('a bad stock is never made', (t) => {
  t.mock.method(console, 'warn', () => {});
  assert.throws(() => new LabelStock({ labels: [] }), TypeError);
  assert.throws(() => new LabelStock({ labels: 'a.png' }), TypeError);
  assert.throws(() => new LabelStock({ labels: [null] }), TypeError);
  assert.throws(() => new LabelStock({ labels: [{ ...LABELS[0], image: ' ' }] }), TypeError);
  assert.throws(() => new LabelStock({ labels: [{ ...LABELS[0], topInk: 'white' }] }), TypeError);
  assert.throws(() => new LabelStock({ labels: [{ ...LABELS[0], bottomInk: '#12345' }] }), TypeError);
});

test('a bad copy gets the first label, with a warning; strict raises', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const stock = new LabelStock({ labels: LABELS });
  assert.equal(stock.forCopy(null).image, 'a.png');
  assert.equal(stock.forCopy({ albumHash: () => -1 }).image, 'a.png');
  assert.equal(stock.forCopy({ albumHash: () => 1.5 }).image, 'a.png');
  assert.equal(warn.mock.callCount(), 3);
  assert.throws(() => new LabelStock({ labels: LABELS, strict: true }).forCopy({}), TypeError);
});

test('each label keeps its own side mark, counting its own way', () => {
  const stock = new LabelStock({ labels: LABELS });
  const marks = [0, 1, 2].map((hash) => stock.forCopy({ albumHash: () => hash }).sideMark);
  assert.deepEqual(marks.map((mark) => mark.numbering), ['1', 'A', 'I']);
  assert.deepEqual(marks[1].printed(2).map((piece) => piece.text), ['SIDE B']);
  assert.throws(() => new LabelStock({ labels: [{ ...LABELS[0], sideMark: null }] }), /label 1 sideMark/);
});
