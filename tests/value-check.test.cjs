/**
 * Tests for ValueCheck, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const ValueCheck = require('../js/value-check.js');

const spec = { name: 'thing', min: 1, max: 10, fallback: 5 };

test('wholeNumber passes a whole number in range, ends included', () => {
  assert.equal(ValueCheck.wholeNumber(1, spec), 1);
  assert.equal(ValueCheck.wholeNumber(10, spec), 10);
});

test('wholeNumber falls back with one warning for out-of-range, fractional, or non-numbers', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  for (const bad of [0, 11, 2.5, '3', null, undefined, NaN]) {
    assert.equal(ValueCheck.wholeNumber(bad, spec), 5);
  }
  assert.equal(warn.mock.callCount(), 7);
  assert.match(warn.mock.calls[0].arguments[0], /^thing must be a whole number from 1 to 10; using the default\.$/);
});

test('number passes fractions in range and falls back outside it', (t) => {
  t.mock.method(console, 'warn', () => {});
  assert.equal(ValueCheck.number(0.25, { name: 'v', min: 0, max: 1, fallback: 0.5 }), 0.25);
  assert.equal(ValueCheck.number(0, { name: 'v', min: 0, max: 1, fallback: 0.5 }), 0);
  assert.equal(ValueCheck.number(1.5, { name: 'v', min: 0, max: 1, fallback: 0.5 }), 0.5);
  assert.equal(ValueCheck.number(Infinity, { name: 'v', min: 0, max: Infinity, fallback: 0.5 }), 0.5);
});

test('text passes non-empty text and falls back for blank or non-text', (t) => {
  t.mock.method(console, 'warn', () => {});
  assert.equal(ValueCheck.text('a', { name: 'n', fallback: 'f' }), 'a');
  assert.equal(ValueCheck.text('  ', { name: 'n', fallback: 'f' }), 'f');
  assert.equal(ValueCheck.text(7, { name: 'n', fallback: 'f' }), 'f');
});

test('func passes a function and falls back otherwise', (t) => {
  t.mock.method(console, 'warn', () => {});
  const f = () => 1;
  const g = () => 2;
  assert.equal(ValueCheck.func(f, { name: 'n', fallback: g }), f);
  assert.equal(ValueCheck.func('nope', { name: 'n', fallback: g }), g);
});

test('strict raises a TypeError instead of warning', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  assert.throws(() => ValueCheck.wholeNumber(0, { ...spec, strict: true }), TypeError);
  assert.throws(() => ValueCheck.text('', { name: 'n', fallback: 'f', strict: true }), TypeError);
  assert.equal(warn.mock.callCount(), 0);
});

test('the warning names the setting, never the bad value', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  ValueCheck.text(12345, { name: 'listener name', fallback: 'x' });
  assert.doesNotMatch(warn.mock.calls[0].arguments[0], /12345/);
});

test('boolean passes true and false, and falls back for anything else', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  assert.equal(ValueCheck.boolean(false, { name: 'n', fallback: true }), false);
  assert.equal(ValueCheck.boolean(true, { name: 'n', fallback: false }), true);
  assert.equal(ValueCheck.boolean('false', { name: 'n', fallback: true }), true);
  assert.equal(ValueCheck.boolean(0, { name: 'n', fallback: true }), true);
  assert.equal(warn.mock.callCount(), 2);
  assert.throws(() => ValueCheck.boolean(1, { name: 'n', fallback: true, strict: true }), TypeError);
});

test('hexColor passes # and six hex digits, and falls back for anything else', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const check = (value) => ValueCheck.hexColor(value, { name: 'c', fallback: '#000000' });
  assert.equal(check('#53a3fF'), '#53a3fF');
  assert.equal(check('#535'), '#000000');
  assert.equal(check('535353'), '#000000');
  assert.equal(check('#53535g'), '#000000');
  assert.equal(check(' #535353'), '#000000');
  assert.equal(check(null), '#000000');
  assert.equal(warn.mock.callCount(), 5);
});

test('risingWholeNumbers passes 1 to maxCount rising whole numbers in range, and copies them', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const fallback = [1];
  const check = (value) => ValueCheck.risingWholeNumbers(value, { name: 'r', min: 1, max: 200, maxCount: 3, fallback });
  const given = [1, 24, 200];
  assert.deepEqual(check(given), [1, 24, 200]);
  assert.notEqual(check(given), given);
  assert.deepEqual(check([7]), [7]);
  for (const bad of [[], [1, 2, 3, 4], [5, 5], [5, 4], [0, 5], [5, 201], [1.5], ['5'], 'x', null]) {
    assert.deepEqual(check(bad), [1]);
  }
  assert.notEqual(check(null), fallback);
  assert.equal(warn.mock.callCount(), 11);
});
