/**
 * Tests for the parts of the page classes that work without a browser:
 * TurntableControls.formatTime, and DebugLog's isWanted, timeOf and textOf (HomePanel has its
 * own file). The rest of each view builds and updates the page, and is checked by looking at it.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const TurntableControls = require('../js/turntable-controls.js');
const DebugLog = require('../js/debug-log.js');

test('TurntableControls.formatTime shows m:ss', () => {
  assert.equal(TurntableControls.formatTime(0), '0:00');
  assert.equal(TurntableControls.formatTime(999), '0:00');
  assert.equal(TurntableControls.formatTime(61000), '1:01');
  assert.equal(TurntableControls.formatTime(379000), '6:19');
  assert.equal(TurntableControls.formatTime(-5000), '0:00');
});

test('DebugLog.isWanted: only when the address names the parameter', () => {
  assert.equal(DebugLog.isWanted('?debug', 'debug'), true);
  assert.equal(DebugLog.isWanted('?x=1&debug=1', 'debug'), true);
  assert.equal(DebugLog.isWanted('', 'debug'), false);
  assert.equal(DebugLog.isWanted('?debugger', 'debug'), false);
  assert.equal(DebugLog.isWanted('?debug', 'trace'), false);
});

test('DebugLog.timeOf shows hh:mm:ss.mmm', () => {
  assert.equal(DebugLog.timeOf(new Date(2026, 0, 1, 9, 5, 3, 7)), '09:05:03.007');
  assert.equal(DebugLog.timeOf(new Date(2026, 0, 1, 23, 59, 59, 999)), '23:59:59.999');
});

test('DebugLog.textOf: errors with their kind and message, objects as JSON, the rest as text', () => {
  assert.match(DebugLog.textOf(new TypeError('boom')), /^TypeError: boom/);
  assert.equal(DebugLog.textOf({ a: 1 }), '{"a":1}');
  assert.equal(DebugLog.textOf('plain'), 'plain');
  assert.equal(DebugLog.textOf(null), 'null');
  const loop = {};
  loop.self = loop;
  assert.equal(DebugLog.textOf(loop), '[object Object]');
});
