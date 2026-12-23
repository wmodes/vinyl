/**
 * Tests for LabelPrinter's layout, through its public interface. Printing itself measures text
 * in a browser, so it is checked by eye in the Turntable view, not here.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const LabelPrinter = require('../js/label-printer.js');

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
