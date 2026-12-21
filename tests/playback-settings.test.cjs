/**
 * Tests for PlaybackSettings, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const PlaybackSettings = require('../js/playback-settings.js');

test('constructor makes a frozen value', () => {
  const s = new PlaybackSettings({ shuffle: true, repeat: 'context' });
  assert.equal(s.shuffle, true);
  assert.equal(s.repeat, 'context');
  assert.ok(Object.isFrozen(s));
});

test('constructor refuses a bad shuffle or repeat', () => {
  assert.throws(() => new PlaybackSettings({ shuffle: 'yes', repeat: 'off' }), TypeError);
  assert.throws(() => new PlaybackSettings({ shuffle: false, repeat: 'all' }), TypeError);
  assert.throws(() => new PlaybackSettings({ shuffle: false }), TypeError);
});

test('ALBUM_ORDER is shuffle off, repeat off', () => {
  assert.equal(PlaybackSettings.ALBUM_ORDER.shuffle, false);
  assert.equal(PlaybackSettings.ALBUM_ORDER.repeat, 'off');
});

test('fromApiState reads shuffle_state and repeat_state', () => {
  const s = PlaybackSettings.fromApiState({ shuffle_state: true, repeat_state: 'track' });
  assert.equal(s.shuffle, true);
  assert.equal(s.repeat, 'track');
});

test('fromApiState gives null for no state or missing settings', () => {
  assert.equal(PlaybackSettings.fromApiState(null), null);
  assert.equal(PlaybackSettings.fromApiState({ repeat_state: 'off' }), null);
  assert.equal(PlaybackSettings.fromApiState({ shuffle_state: false, repeat_state: 'all' }), null);
});

test('fromDeviceState maps the SDK repeat number to its name', () => {
  assert.equal(PlaybackSettings.fromDeviceState({ shuffle: false, repeat_mode: 0 }).repeat, 'off');
  assert.equal(PlaybackSettings.fromDeviceState({ shuffle: false, repeat_mode: 1 }).repeat, 'context');
  assert.equal(PlaybackSettings.fromDeviceState({ shuffle: true, repeat_mode: 2 }).repeat, 'track');
});

test('fromDeviceState gives null for no state or unknown values', () => {
  assert.equal(PlaybackSettings.fromDeviceState(null), null);
  assert.equal(PlaybackSettings.fromDeviceState({ repeat_mode: 0 }), null);
  assert.equal(PlaybackSettings.fromDeviceState({ shuffle: true, repeat_mode: 3 }), null);
});

test('matches compares with what the device reports', () => {
  const on = new PlaybackSettings({ shuffle: true, repeat: 'off' });
  assert.equal(on.matches({ shuffle: true, repeat_mode: 0 }), true);
  assert.equal(on.matches({ shuffle: false, repeat_mode: 0 }), false);
  assert.equal(on.matches({ shuffle: true, repeat_mode: 1 }), false);
  assert.equal(on.matches(null), false);
});

test('describe reads naturally', () => {
  assert.equal(new PlaybackSettings({ shuffle: true, repeat: 'off' }).describe(), 'shuffle on, repeat off');
  assert.equal(PlaybackSettings.ALBUM_ORDER.describe(), 'shuffle off, repeat off');
});
