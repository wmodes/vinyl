/**
 * Tests for LabelPrinter's layout, through its public interface. How the print looks is
 * checked by eye (dev/label-sheet.html); here a stand-in for the SVG shows what is printed.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
globalThis.SideMark = require('../js/side-mark.js');
const LabelCopy = require('../js/label-copy.js');
const LabelPrinter = require('../js/label-printer.js');
const SideDivider = require('../js/side-divider.js');

const printer = new LabelPrinter({ layout: { printRadiusPx: 100, lineHeightEm: 1.2, capHeightEm: 0.7 } });

test('splitLines: one line, or two with the longer as short as it can be', () => {
  assert.deepEqual(LabelPrinter.splitLines('  REPRISE   RECORDS ', 1), ['REPRISE RECORDS']);
  assert.deepEqual(LabelPrinter.splitLines('STRATA-EAST RECORDS', 2), ['STRATA-EAST', 'RECORDS']);
  assert.deepEqual(LabelPrinter.splitLines('A B C DDDDDD', 2), ['A B C', 'DDDDDD']);
  assert.deepEqual(LabelPrinter.splitLines('COLUMBIA', 2), ['COLUMBIA']);
});

test('clockTime: m:ss, rounded to the second', () => {
  assert.equal(LabelPrinter.clockTime(214), '3:34');
  assert.equal(LabelPrinter.clockTime(59.6), '1:00');
  assert.equal(LabelPrinter.clockTime(5), '0:05');
  assert.equal(LabelPrinter.clockTime(-3), '0:00');
});

test('widthAt: the chord of the print circle, none at or past its edge', () => {
  assert.equal(printer.widthAt(0), 200);
  assert.equal(printer.widthAt(60), 160);
  assert.equal(printer.widthAt(-60), 160);
  assert.equal(printer.widthAt(100), 0);
  assert.equal(printer.widthAt(120), 0);
});

test('layoutRows: centered in the zone, first row by its capitals, the rest by line height', () => {
  const rows = printer.layoutRows([{ parts: ['A'], size: 10 }, { parts: ['B'], size: 10 }], [20, 40]);
  // Heights 7 and 12: 19 tall, centered in 20..40 starts at 20.5.
  assert.equal(rows[0].baseline, 27.5);
  assert.equal(rows[1].baseline, 39.5);
  // Each row's room is the circle's width at its far edge (its baseline, below the center).
  assert.equal(rows[1].room, printer.widthAt(39.5));
});

test('layoutRows: a block taller than its zone starts at its top; rows past the bottom get no room', () => {
  const tall = Array.from({ length: 5 }, () => ({ parts: ['x'], size: 10 }));
  const rows = printer.layoutRows(tall, [20, 40]);
  assert.equal(rows[0].baseline, 27);
  assert.ok(rows.at(-1).baseline > 40);
  assert.equal(rows.at(-1).room, 0);
});

test('layoutRows: above the spindle, a row\'s far edge is its capitals\' top', () => {
  const [row] = printer.layoutRows([{ parts: ['A'], size: 20 }], [-60, -40]);
  assert.equal(row.baseline, -43);
  assert.equal(row.room, printer.widthAt(-43 - 14));
});

/** A stand-in for an SVG element: keeps what is put on it, and counts all text as fitting. */
class FakeElement {
  constructor() { this.attributes = {}; this.children = []; this.textContent = ''; this.ownerDocument = { createElementNS: () => new FakeElement() }; }

  setAttribute(name, value) { this.attributes[name] = value; }

  appendChild(child) { this.children.push(child); return child; }

  replaceChildren() { this.children = []; }

  getComputedTextLength() { return 0; }

  texts() { return [this.textContent, ...this.children.flatMap((c) => c.texts())].filter(Boolean); }
}

/** Print a side of an album of four songs, two to a side. */
function printed(...side) {
  const { VINYL_SETTINGS: C } = require('../js/config.js');
  const full = new LabelPrinter({
    layout: {
      font: 'Plain', printRadiusPx: 138, lineHeightEm: 1.12, capHeightEm: 0.72, companyZonePx: C.labelCompanyZonePx,
      companySizesPx: [40, 14], detailsZonePx: [46, 112], titleSizePx: 13, artistSizePx: 11, songSizePx: 8, smallestPercent: 55,
      columnGapPx: 8, catalogAtPx: [0, -42], catalogSizePx: 9, copyrightZonePx: [114, 126], copyrightSizesPx: [7, 5],
    },
    divider: new SideDivider({ longestAverageMinutes: 27 }),
  });
  const copy = new LabelCopy({ id: 'a', title: 'T', songs: ['Wa', 'Xb', 'Yc', 'Zd'].map((name) => ({ name, seconds: 60 })) });
  const piece = { atPx: [-9, 7], sizePx: 12, weight: 300, font: 'Futura', ink: '#5d2a00' };
  const sideMark = new SideMark({
    numbering: 'A', pieces: [{ ...piece, text: 'Side' }, { ...piece, text: '{side}', italic: true, align: 'left' }],
  });
  const svg = new FakeElement();
  full.print(svg, copy, { topInk: '#ffffff', bottomInk: '#000000', sideMark }, ...side);
  return svg;
}

test('print: each side has its own songs, counted from 1', () => {
  assert.match(printed(1).texts().join('|'), /1\. Wa \(1:00\)\|2\. Xb \(1:00\)/);
  assert.doesNotMatch(printed(1).texts().join('|'), /Yc|Zd/);
  assert.match(printed(2).texts().join('|'), /1\. Yc \(1:00\)\|2\. Zd \(1:00\)/);
  assert.deepEqual(printed().texts(), printed(1).texts());
  assert.doesNotMatch(printed(3).texts().join('|'), /\d\. /);
});

test('print: the side mark, just as the label sets it', () => {
  const [word, letter] = printed(2).children.slice(-2);
  assert.deepEqual([word.textContent, letter.textContent], ['Side', 'B']);
  assert.deepEqual(word.attributes, {
    x: -9, y: 7, 'font-size': 12, 'font-weight': 300, 'font-family': 'Futura', 'font-style': 'normal', 'text-anchor': 'middle', fill: '#5d2a00',
  });
  assert.equal(letter.attributes['font-style'], 'italic');
  assert.equal(letter.attributes['text-anchor'], 'start');
});
