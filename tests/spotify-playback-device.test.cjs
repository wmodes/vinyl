/**
 * Tests for SpotifyPlaybackDevice, through its public interface, with a fake SDK player.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
const SpotifyPlaybackDevice = require('../js/spotify-playback-device.js');

/**
 * A stand-in for the SDK's Spotify.Player that tests drive by emitting events.
 * FakePlayer.behavior sets how the next player connects; makeDevice resets it.
 */
class FakePlayer {
  static behavior = { connectResult: true, readyOnConnect: 'dev-1' };

  constructor(options) {
    this.options = options;
    this.listeners = {};
    this.calls = [];
    this.state = null;
    this.connectResult = FakePlayer.behavior.connectResult;
    this.readyOnConnect = FakePlayer.behavior.readyOnConnect;
    this.failCommands = false;
    FakePlayer.last = this;
  }

  addListener(event, fn) { (this.listeners[event] ||= []).push(fn); }

  emit(event, payload) { (this.listeners[event] || []).forEach((fn) => fn(payload)); }

  activateElement() { this.calls.push('activateElement'); }

  async connect() {
    this.calls.push('connect');
    if (this.connectResult && this.readyOnConnect) {
      queueMicrotask(() => this.emit('ready', { device_id: this.readyOnConnect }));
    }
    return this.connectResult;
  }

  async getCurrentState() { return this.state; }

  async pause() { this.record('pause'); }

  async resume() { this.record('resume'); }

  async nextTrack() { this.record('nextTrack'); }

  async previousTrack() { this.record('previousTrack'); }

  async setVolume(v) { this.record(`setVolume ${v}`); }

  record(name) {
    if (this.failCommands) throw new Error('sdk');
    this.calls.push(name);
  }
}

/** A device with a fake player and a fake timer. */
function makeDevice({ readyTimeoutMs = 1000, token = 'tok', connectResult = true, readyOnConnect = 'dev-1' } = {}) {
  FakePlayer.behavior = { connectResult, readyOnConnect };
  const timers = [];
  const device = new SpotifyPlaybackDevice({
    PlayerClass: FakePlayer,
    name: 'Turntable',
    volume: 0.4,
    getAccessToken: async () => token,
    readyTimeoutMs,
    schedule: (fn, ms) => { const t = { fn, ms, cancelled: false }; timers.push(t); return t; },
    cancel: (t) => { if (t) t.cancelled = true; },
  });
  return { device, timers };
}

/** An SDK-like state. */
function state(uri, position = 0, paused = false) {
  return { position, paused, track_window: { current_track: { uri } } };
}

test('connect creates the player with name and volume, activates it, and gives the device ID', async () => {
  const { device } = makeDevice();
  assert.equal(await device.connect(), 'dev-1');
  const player = FakePlayer.last;
  assert.equal(player.options.name, 'Turntable');
  assert.equal(player.options.volume, 0.4);
  assert.deepEqual(player.calls.slice(0, 2), ['activateElement', 'connect']);
  assert.equal(device.deviceId, 'dev-1');
});

test('the SDK gets the token through getOAuthToken', async () => {
  const { device } = makeDevice({ token: 'abc' });
  await device.connect();
  const token = await new Promise((resolve) => FakePlayer.last.options.getOAuthToken(resolve));
  assert.equal(token, 'abc');
});

test('without a token the SDK is never handed one', async () => {
  const { device } = makeDevice({ token: null });
  await device.connect();
  const handed = [];
  FakePlayer.last.options.getOAuthToken((token) => handed.push(token));
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(handed, []);
});

test('connect gives null with a warning when the player never becomes ready', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { device, timers } = makeDevice({ readyTimeoutMs: 5000, readyOnConnect: null });
  const pending = device.connect();
  await new Promise((r) => setImmediate(r));
  assert.equal(timers[0].ms, 5000);
  timers[0].fn();
  assert.equal(await pending, null);
  assert.equal(warn.mock.callCount(), 1);
});

test('connect gives null when the SDK refuses to connect', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { device } = makeDevice({ connectResult: false });
  assert.equal(await device.connect(), null);
});

test('connecting twice reuses the player', async () => {
  const { device } = makeDevice();
  await device.connect();
  const first = FakePlayer.last;
  assert.equal(await device.connect(), 'dev-1');
  assert.equal(FakePlayer.last, first);
});

test('state reports reach listeners, with repeats dropped', async () => {
  const { device } = makeDevice();
  await device.connect();
  const seen = [];
  device.onStateChange((s) => seen.push(s && s.position));
  const player = FakePlayer.last;
  player.emit('player_state_changed', state('a', 0));
  player.emit('player_state_changed', state('a', 0));
  player.emit('player_state_changed', state('a', 0, true));
  player.emit('player_state_changed', state('a', 1200, true));
  player.emit('player_state_changed', null);
  player.emit('player_state_changed', null);
  assert.deepEqual(seen, [0, 0, 1200, null]);
});

test('onStateChange returns a function that stops listening', async () => {
  const { device } = makeDevice();
  await device.connect();
  const seen = [];
  const stop = device.onStateChange((s) => seen.push(s));
  stop();
  FakePlayer.last.emit('player_state_changed', state('a'));
  assert.equal(seen.length, 0);
});

test('SDK errors reach onError listeners with their kind and message', async () => {
  const { device } = makeDevice();
  await device.connect();
  const seen = [];
  device.onError((kind, message) => seen.push(`${kind}: ${message}`));
  FakePlayer.last.emit('account_error', { message: 'Premium required' });
  FakePlayer.last.emit('autoplay_failed');
  assert.deepEqual(seen, ['account_error: Premium required', 'autoplay_failed: ']);
});

test('not_ready forgets the device ID', async () => {
  const { device } = makeDevice();
  await device.connect();
  FakePlayer.last.emit('not_ready', { device_id: 'dev-1' });
  assert.equal(device.deviceId, null);
});

test('waitForState gives the current state when it already passes', async () => {
  const { device } = makeDevice();
  await device.connect();
  FakePlayer.last.state = state('a', 5);
  assert.equal((await device.waitForState((s) => s && s.position === 5, 1000)).position, 5);
});

test('waitForState waits for a passing report and cancels its timeout', async () => {
  const { device, timers } = makeDevice();
  await device.connect();
  const pending = device.waitForState((s) => s && s.paused, 1000);
  await new Promise((r) => setImmediate(r));
  FakePlayer.last.emit('player_state_changed', state('a', 1));
  FakePlayer.last.emit('player_state_changed', state('a', 2, true));
  assert.equal((await pending).position, 2);
  assert.equal(timers.at(-1).cancelled, true);
});

test('waitForState gives null on timeout', async () => {
  const { device, timers } = makeDevice();
  await device.connect();
  const pending = device.waitForState(() => false, 750);
  await new Promise((r) => setImmediate(r));
  const timer = timers.find((t) => t.ms === 750);
  timer.fn();
  assert.equal(await pending, null);
});

test('commands reach the SDK and report true', async () => {
  const { device } = makeDevice();
  await device.connect();
  assert.equal(await device.pause(), true);
  assert.equal(await device.resume(), true);
  assert.equal(await device.nextTrack(), true);
  assert.equal(await device.previousTrack(), true);
  assert.equal(await device.setVolume(0.7), true);
  assert.deepEqual(FakePlayer.last.calls.slice(2), ['pause', 'resume', 'nextTrack', 'previousTrack', 'setVolume 0.7']);
});

test('commands before connecting, or that the SDK rejects, warn and report false', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { device } = makeDevice();
  assert.equal(await device.pause(), false);
  await device.connect();
  FakePlayer.last.failCommands = true;
  assert.equal(await device.resume(), false);
  assert.equal(warn.mock.callCount(), 2);
});

test('setVolume out of range uses the starting volume, with a warning', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { device } = makeDevice();
  await device.connect();
  await device.setVolume(3);
  assert.equal(FakePlayer.last.calls.at(-1), 'setVolume 0.4');
  assert.equal(warn.mock.callCount(), 1);
});

test('currentState is null before connecting', async () => {
  const { device } = makeDevice();
  assert.equal(await device.currentState(), null);
});

test('a volume set before connecting is kept, without a warning, for the player when it is made', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { device } = makeDevice();
  assert.equal(await device.setVolume(0.8), false);
  await device.connect();
  assert.equal(FakePlayer.last.options.volume, 0.8);
  assert.equal(warn.mock.callCount(), 0);
});
