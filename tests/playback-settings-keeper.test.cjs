/**
 * Tests for PlaybackSettingsKeeper, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
const PlaybackSettings = require('../js/playback-settings.js');
const PlaybackSettingsKeeper = require('../js/playback-settings-keeper.js');

const { NOTHING, RESTORED, NOT_APPLIED } = PlaybackSettingsKeeper.RESTORE;
const SHUFFLE_ON = new PlaybackSettings({ shuffle: true, repeat: 'off' });
const REPEAT_ALL = new PlaybackSettings({ shuffle: false, repeat: 'context' });

/**
 * A keeper with fakes. The fake device reports `reported` (an SDK-like state) to waitForState;
 * the fake API records what it was asked to apply.
 */
function makeKeeper({ reported = null, timeoutMs = 3000 } = {}) {
  const applied = [];
  const waits = [];
  const api = { applySettings: async (settings, deviceId) => { applied.push({ settings, deviceId }); return true; } };
  const device = {
    waitForState: async (test, ms) => { waits.push(ms); return test(reported) ? reported : null; },
  };
  const keeper = new PlaybackSettingsKeeper({
    api, device, albumOrder: PlaybackSettings.ALBUM_ORDER, confirmTimeoutMs: timeoutMs,
  });
  return { keeper, applied, waits };
}

test('nothing is saved at first, and restore reports nothing', async () => {
  const { keeper, applied } = makeKeeper();
  assert.equal(keeper.savedSettings(), null);
  assert.equal(await keeper.restore('dev1'), NOTHING);
  assert.equal(applied.length, 0);
});

test('remember keeps the first settings until they are put back', () => {
  const { keeper } = makeKeeper();
  keeper.remember(SHUFFLE_ON);
  keeper.remember(REPEAT_ALL);
  assert.equal(keeper.savedSettings(), SHUFFLE_ON);
});

test('remember ignores null', () => {
  const { keeper } = makeKeeper();
  keeper.remember(null);
  keeper.remember(SHUFFLE_ON);
  assert.equal(keeper.savedSettings(), SHUFFLE_ON);
});

test('setAlbumOrder applies shuffle off, repeat off to the device', async () => {
  const { keeper, applied } = makeKeeper();
  assert.equal(await keeper.setAlbumOrder('dev1'), true);
  assert.deepEqual(applied, [{ settings: PlaybackSettings.ALBUM_ORDER, deviceId: 'dev1' }]);
});

test('restore applies the saved settings and clears them once the device reports them', async () => {
  const { keeper, applied, waits } = makeKeeper({ reported: { shuffle: true, repeat_mode: 0 }, timeoutMs: 2500 });
  keeper.remember(SHUFFLE_ON);
  assert.equal(await keeper.restore('dev1'), RESTORED);
  assert.deepEqual(applied, [{ settings: SHUFFLE_ON, deviceId: 'dev1' }]);
  assert.deepEqual(waits, [2500]);
  assert.equal(keeper.savedSettings(), null);
});

test('restore keeps the settings when the device does not report them, for a later try', async () => {
  const { keeper } = makeKeeper({ reported: { shuffle: false, repeat_mode: 0 } });
  keeper.remember(SHUFFLE_ON);
  assert.equal(await keeper.restore('dev1'), NOT_APPLIED);
  assert.equal(keeper.savedSettings(), SHUFFLE_ON);
});

test('after a restore, the next remember saves anew', async () => {
  const { keeper } = makeKeeper({ reported: { shuffle: true, repeat_mode: 0 } });
  keeper.remember(SHUFFLE_ON);
  await keeper.restore('dev1');
  keeper.remember(REPEAT_ALL);
  assert.equal(keeper.savedSettings(), REPEAT_ALL);
});

test('a bad confirm timeout falls back with a warning; strict raises', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  makeKeeper({ timeoutMs: -1 });
  assert.equal(warn.mock.callCount(), 1);
  assert.throws(() => new PlaybackSettingsKeeper({
    api: {}, device: {}, albumOrder: PlaybackSettings.ALBUM_ORDER, confirmTimeoutMs: 'x', strict: true,
  }), TypeError);
});
