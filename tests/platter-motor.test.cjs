/**
 * Tests for PlatterMotor, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
const PlatterMotor = require('../js/platter-motor.js');

const close = (actual, expected, what) => assert.ok(Math.abs(actual - expected) < 1e-9, `${what}: ${actual} is not ${expected}`);
const motor = () => new PlatterMotor({ rpm: 30, spinUpSeconds: 0.5, spinDownSeconds: 1, strict: true });  // 180°/s

test('it starts stopped, off, at 0°', () => {
  const m = motor();
  assert.equal(m.isOn(), false);
  assert.equal(m.isTurning(), false);
  assert.equal(m.turn(1), 0);
});

test('switched on, it reaches full speed in spinUpSeconds, turning by the average speed', () => {
  const m = motor();
  m.switchOn();
  close(m.turn(0.25), 11.25, 'a quarter second ramping to half speed averages 45°/s');
  close(m.speedFraction(), 0.5, 'half speed');
  close(m.turn(0.25), 11.25 + 33.75, 'on to full speed, averaging 135°/s');
  close(m.speedFraction(), 1, 'full speed');
  close(m.turn(1), 45 + 180, 'a second at full speed is 180°');
  close(m.speedFraction(), 1, 'stays at full speed');
});

test('switched off, it coasts to a stop in spinDownSeconds and stays put', () => {
  const m = motor();
  m.switchOn();
  m.turn(0.5);
  const at = m.turn(0);
  m.switchOff();
  assert.equal(m.isOn(), false);
  close(m.turn(0.5), at + 67.5, 'half the coast');
  assert.equal(m.isTurning(), true);
  close(m.turn(0.5), at + 90, 'stopped after the whole coast');
  assert.equal(m.isTurning(), false);
  close(m.turn(5), at + 90, 'a stopped platter stays put');
});

test('stoppingDistanceDeg: how far it still turns when switched off, and it does turn that far', () => {
  const m = motor();
  assert.equal(m.stoppingDistanceDeg(), 0);
  m.switchOn();
  m.turn(0.5);
  close(m.stoppingDistanceDeg(), 90, 'from 180°/s slowing at 180°/s²');
  const from = m.turn(0);
  m.switchOff();
  close(m.turn(2) - from, 90, 'and it coasts exactly that far');
  const instant = new PlatterMotor({ rpm: 30, spinUpSeconds: 0, spinDownSeconds: 0, strict: true });
  instant.switchOn();
  instant.turn(1);
  assert.equal(instant.stoppingDistanceDeg(), 0);
});

test('the angle wraps at 360°', () => {
  const m = motor();
  m.switchOn();
  m.turn(0.5);
  for (let i = 0; i < 10; i += 1) { m.turn(0.7); }
  const angle = m.turn(0);
  assert.ok(angle >= 0 && angle < 360);
  close(angle, (45 + 10 * 0.7 * 180) % 360, 'wrapped');
});

test('a zero ramp jumps to the speed at once', () => {
  const m = new PlatterMotor({ rpm: 30, spinUpSeconds: 0, spinDownSeconds: 0, strict: true });
  m.switchOn();
  close(m.turn(0.1), 18, 'with no ramp it turns at full speed at once');
  close(m.speedFraction(), 1, 'full speed');
  close(m.turn(0), 18, 'no time, no turn (and no ramp to divide by)');
  m.switchOff();
  m.turn(0.1);
  assert.equal(m.isTurning(), false);
});

test('a bad time turns it not at all', () => {
  const m = motor();
  m.switchOn();
  for (const bad of [-1, NaN, undefined, 'x']) {
    assert.equal(m.turn(bad), 0);
  }
});

test('bad settings take their fallbacks with a warning, or raise when strict', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const m = new PlatterMotor({ rpm: 0, spinUpSeconds: -1, spinDownSeconds: 11 });
  assert.equal(warn.mock.callCount(), 3);
  m.switchOn();
  m.turn(0.5);
  close(m.speedFraction(), 1, 'the fallback spin-up is half a second');
  assert.throws(() => new PlatterMotor({ rpm: 0, spinUpSeconds: 1, spinDownSeconds: 1, strict: true }), TypeError);
});
