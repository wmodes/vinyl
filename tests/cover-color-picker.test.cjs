/**
 * Tests for CoverColorPicker, through its public interface, with a stand-in for reading a cover.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
const CoverColorPicker = require('../js/cover-color-picker.js');

const SETTINGS = { lightnessMinPercent: 20, lightnessMaxPercent: 60, saturationMinPercent: 15, plainColor: '#535353' };
/** A picker whose covers all read as the given color. */
const pickerReading = (color, extra = {}) => new CoverColorPicker({ readColor: () => color, ...SETTINGS, ...extra });

test('a colorful cover gives its own color', () => {
  assert.equal(pickerReading({ h: 210, s: 60, l: 40 }).colorOf('cover'), 'hsl(210 60% 40%)');
});

test('the readColor function is handed the cover', () => {
  const seen = [];
  new CoverColorPicker({ readColor: (image) => { seen.push(image); return { h: 0, s: 50, l: 50 }; }, ...SETTINGS }).colorOf('the cover');
  assert.deepEqual(seen, ['the cover']);
});

test('lightness is kept within its range, ends included', () => {
  assert.equal(pickerReading({ h: 10, s: 80, l: 5 }).colorOf('c'), 'hsl(10 80% 20%)');
  assert.equal(pickerReading({ h: 10, s: 80, l: 95 }).colorOf('c'), 'hsl(10 80% 60%)');
  assert.equal(pickerReading({ h: 10, s: 80, l: 20 }).colorOf('c'), 'hsl(10 80% 20%)');
  assert.equal(pickerReading({ h: 10, s: 80, l: 60 }).colorOf('c'), 'hsl(10 80% 60%)');
});

test('a cover with no real color gets the plain color; one at the minimum keeps its own', () => {
  assert.equal(pickerReading({ h: 0, s: 0, l: 2 }).colorOf('c'), '#535353');
  assert.equal(pickerReading({ h: 0, s: 14, l: 50 }).colorOf('c'), '#535353');
  assert.equal(pickerReading({ h: 0, s: 15, l: 50 }).colorOf('c'), 'hsl(0 15% 50%)');
});

test('a cover that cannot be read gets the plain color, with a warning', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const failing = new CoverColorPicker({ readColor: () => { throw new Error('tainted'); }, ...SETTINGS });
  assert.equal(failing.colorOf('c'), '#535353');
  assert.equal(pickerReading(null).colorOf('c'), '#535353');
  assert.equal(pickerReading({ h: 0, s: 50, l: 101 }).colorOf('c'), '#535353');
  assert.equal(pickerReading({ h: 361, s: 50, l: 50 }).colorOf('c'), '#535353');
  assert.equal(pickerReading({ h: 0, s: -1, l: 50 }).colorOf('c'), '#535353');
  assert.equal(warn.mock.callCount(), 5);
  assert.ok(warn.mock.calls.every((call) => !String(call.arguments[0]).includes('tainted')));
});

test('strict raises instead of falling back', () => {
  const failing = new CoverColorPicker({ readColor: () => { throw new Error('tainted'); }, ...SETTINGS, strict: true });
  assert.throws(() => failing.colorOf('c'), /tainted/);
  assert.throws(() => pickerReading(null, { strict: true }).colorOf('c'), TypeError);
  assert.throws(() => pickerReading(null, { plainColor: 'grey', strict: true }), TypeError);
});

test('bad settings fall back to the defaults, each with a warning', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const picker = new CoverColorPicker({ readColor: 'no', lightnessMinPercent: 70, lightnessMaxPercent: 30, saturationMinPercent: 101, plainColor: 'grey' });
  assert.equal(picker.colorOf('c'), '#535353');   // readColor fell back to reading nothing
  assert.equal(warn.mock.callCount(), 5);   // readColor, min above max, saturation, plain color, no color
  const swapped = new CoverColorPicker({ readColor: () => ({ h: 1, s: 50, l: 90 }), ...SETTINGS, lightnessMinPercent: 70, lightnessMaxPercent: 30 });
  assert.equal(swapped.colorOf('c'), 'hsl(1 50% 60%)');   // the default range, 20 to 60
});
