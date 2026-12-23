/**
 * Tests for Turntable, through its public interface, with the real AlbumEndGuard and
 * PlaybackSettingsKeeper and fakes for Spotify, the sounds and the clock.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
globalThis.Album = require('../js/album.js');
globalThis.PlaybackSettings = require('../js/playback-settings.js');
globalThis.PlaybackSettingsKeeper = require('../js/playback-settings-keeper.js');
globalThis.AlbumEndGuard = require('../js/album-end-guard.js');
globalThis.AlbumTimeline = require('../js/album-timeline.js');
globalThis.ArmTiming = require('../js/arm-timing.js');
const Turntable = require('../js/turntable.js');

const ALBUM = new Album({ id: '1234567890abcdefghijkl', name: 'Closing Time', artist: 'Tom Waits' });
const TRACKS = ['spotify:track:a', 'spotify:track:b', 'spotify:track:c'];
const VARIANTS = {
  needleDrop: { file: 'drop', needleLandsSeconds: 0.4, musicStartsSeconds: 3.5, crackleStartsSeconds: 3.5 },
  needleLift: { file: 'lift', playFromSeconds: 3, needleUpSeconds: 6.6 },
  scratch: { file: 'scratch' },
};

const ARM_TIMING = new ArmTiming({ liftSeconds: 0.4, lowerSeconds: 1, swingSeconds: 1.2, hoverSeconds: 0.4 });
// From choosing an album (set up at once here): the arm cues (lift and swing, 1.6 s), the needle
// is lowered (1 s) with the drop sound started 0.6 s in so its thump (0.4 s) comes as it lands,
// and the music starts 3.5 s into the sound.
const DROP_MS = 1600;
const SOUND_MS = DROP_MS + 600;
const MUSIC_MS = SOUND_MS + 3500;

/** A clock whose timers run only when it is advanced. */
class FakeClock {
  constructor() { this.now = 0; this.timers = []; }
  schedule(fn, ms) { const t = { fn, at: this.now + ms, done: false }; this.timers.push(t); return t; }
  cancel(t) { if (t) { t.done = true; } }
  /** Move time on, running each timer that comes due, in time order. */
  async advance(ms) {
    const end = this.now + ms;
    for (;;) {
      const due = this.timers.filter((t) => !t.done && t.at <= end).sort((x, y) => x.at - y.at)[0];
      if (!due) { break; }
      this.now = due.at;
      due.done = true;
      due.fn();
      await settle();
    }
    this.now = end;
  }
}

/** Let pending promises run. */
async function settle() {
  for (let i = 0; i < 20; i += 1) { await Promise.resolve(); }
}

/** A turntable wired as the app wires it; returns it and what happened, with times. */
function makeTurntable() {
  const clock = new FakeClock();
  const events = [];
  const log = (what) => events.push({ at: clock.now, what });
  const device = {
    connectsTo: 'device1',       // what connect() gives; null for a player that never connects
    deviceId: 'device1',
    state: null,                 // what currentState() reports
    currentState: async () => device.state,
    connect: async () => device.connectsTo,
    waitForState: async () => null,
    pause: async () => { log('music paused'); return true; },
    resume: async () => { log('music resumed'); return true; },
    nextTrack: async () => { log('next track'); return true; },
    previousTrack: async () => { log('previous track'); return true; },
    setVolume: async (v) => { log(`music volume ${v}`); return true; },
  };
  const api = {
    tracks: TRACKS,
    getAlbumTracks: () => new Promise((resolve) => {
      const list = api.tracks.map((uri) => ({ uri, name: `name of ${uri}`, artist: `artist of ${uri}`, seconds: api.seconds }));
      if (api.tracksTakeMs > 0) { clock.schedule(() => resolve(list), api.tracksTakeMs); } else { resolve(list); }
    }),
    tracksTakeMs: 0,               // how long reading the tracks takes, on the clock
    seconds: 60,                   // each track's length
    getPlaybackState: async () => ({ shuffle_state: true, repeat_state: 'off' }),
    transferPlayback: async () => true,
    applySettings: async () => true,
    playAlbum: async (albumId, deviceId, firstTrackUri) => {
      log('music starts');
      api.startedAt = firstTrackUri;
      return api.accepts;
    },
    accepts: true,                 // what playAlbum answers; false when Spotify refuses
  };
  const sounds = {
    unlock: () => {},
    choose: (kind) => VARIANTS[kind] || null,
    play: (variant) => { log(`sound ${variant.file}`); return true; },
    startCrackle: () => log('crackle on'),
    stopCrackle: () => log('crackle off'),
    setVolume: (v) => log(`sounds volume ${v}`),
  };
  const settingsKeeper = new PlaybackSettingsKeeper({
    api, device, albumOrder: PlaybackSettings.ALBUM_ORDER, confirmTimeoutMs: 1000,
  });
  let turntable = null;
  const guard = new AlbumEndGuard({
    leadMs: 500,
    pause: () => device.pause(),
    onEnd: (reason) => turntable.albumEnded(reason),
    schedule: (fn, ms) => clock.schedule(fn, ms),
    cancel: (t) => clock.cancel(t),
  });
  turntable = new Turntable({
    device, api, guard, settingsKeeper, sounds,
    armTiming: ARM_TIMING,
    needleDropDelayMs: 500,
    settingsWaitMs: 1000,
    scratchOnNext: true,
    scratchOnPrevious: true,
    schedule: (fn, ms) => clock.schedule(fn, ms),
    cancel: (t) => clock.cancel(t),
  });
  const problems = [];
  turntable.onProblem((problem) => problems.push(problem));
  turntable.onNeedle((move) => log(`needle ${move}`));
  const what = () => events.map((e) => e.what);
  const at = (name) => (events.filter((e) => e.what === name).at(-1) || {}).at;   // the latest
  return { turntable, guard, clock, events, what, at, device, api, problems };
}

/** An SDK-like state. */
function state(uri, { position = 0, duration = 60000, paused = false } = {}) {
  return { position, duration, paused, track_window: { current_track: { uri, name: uri } } };
}

/** Start the album and run it to playing. */
async function startPlaying(t) {
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(MUSIC_MS);
  assert.equal(t.turntable.status(), Turntable.STATUS.PLAYING);
}

test('choosing an album: once the arm has cued, the needle is lowered onto the drop sound\'s thump; then the music', async () => {
  const t = makeTurntable();
  t.turntable.playAlbum(ALBUM);
  await settle();
  assert.equal(t.turntable.status(), Turntable.STATUS.STARTING);
  await t.clock.advance(MUSIC_MS);
  assert.equal(t.at('needle lowering'), DROP_MS, 'not before the arm has cued');
  assert.equal(t.at('sound drop') + 400, t.at('needle lowering') + 1000, 'the thump as the needle lands');
  assert.equal(t.at('music starts'), MUSIC_MS);
  assert.equal(t.at('crackle on'), MUSIC_MS);
  assert.equal(t.turntable.status(), Turntable.STATUS.PLAYING);
});

test('a slow set-up drops the needle the drop delay after it, the arm long since cued', async () => {
  const t = makeTurntable();
  t.api.tracksTakeMs = 3000;
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(10000);
  assert.equal(t.at('needle lowering'), 3500);
  assert.equal(t.at('sound drop'), 4100);
});

test('a drop sound whose thump comes later than the lowering takes starts first, and the lowering waits', async () => {
  const t = makeTurntable();
  VARIANTS.needleDrop.needleLandsSeconds = 1.5;
  try {
    t.turntable.playAlbum(ALBUM);
    await settle();
    await t.clock.advance(10000);
    assert.equal(t.at('sound drop'), DROP_MS);
    assert.equal(t.at('needle lowering'), DROP_MS + 500);
  } finally {
    VARIANTS.needleDrop.needleLandsSeconds = 0.4;
  }
});

test('after the last track the needle lifts from the run-out groove', async () => {
  const t = makeTurntable();
  await startPlaying(t);
  const start = t.clock.now;
  t.guard.update(state(TRACKS[2], { position: 0, duration: 60000 }));
  await t.clock.advance(70000);
  // The music stops the lead time before the end; the lift plays then, and the crackle stops
  // when the needle comes up (needleUpSeconds less playFromSeconds into the sound).
  assert.equal(t.at('music paused') - start, 59500);
  assert.equal(t.at('sound lift') - start, 59500);
  assert.equal(t.at('crackle off') - start, 59500 + 3600);
  assert.equal(t.at('needle lifting') - start, 59500 + 3600, 'the needle rides the run-out until then');
  assert.equal(t.turntable.status(), Turntable.STATUS.ENDED);
});

test('leaving the album some other way stops the crackle at once, with no lift', async () => {
  const t = makeTurntable();
  await startPlaying(t);
  const start = t.clock.now;
  t.guard.update(state('spotify:track:autoplay'));
  await settle();
  assert.equal(t.at('crackle off') - start, 0);
  assert.equal(t.at('needle lifting') - start, 0);
  assert.ok(!t.what().includes('sound lift'));
  assert.equal(t.turntable.status(), Turntable.STATUS.ENDED);
});

test('a second end report does not lift the needle again', async () => {
  const t = makeTurntable();
  await startPlaying(t);
  await t.turntable.albumEnded(AlbumEndGuard.REASON.LAST_TRACK_ENDED);
  await t.turntable.albumEnded(AlbumEndGuard.REASON.LAST_TRACK_ENDED);
  assert.equal(t.what().filter((w) => w === 'sound lift').length, 1);
});

test('pause lifts the needle and stops the music at once; resume lowers it and the music comes as it lands', async () => {
  const t = makeTurntable();
  await startPlaying(t);
  const before = t.events.length;
  await t.turntable.pause();
  assert.equal(t.turntable.status(), Turntable.STATUS.PAUSED);
  assert.equal(await t.turntable.resume(), true);
  assert.equal(t.turntable.status(), Turntable.STATUS.PLAYING);
  assert.deepEqual(t.what().slice(before), ['crackle off', 'needle lifting', 'music paused', 'needle lowering']);
  await t.clock.advance(999);
  assert.ok(!t.what().includes('music resumed'));
  await t.clock.advance(1);
  assert.deepEqual(t.what().slice(before + 4), ['crackle on', 'music resumed']);
});

test('pausing while the needle is still coming down keeps the music stopped', async () => {
  const t = makeTurntable();
  await startPlaying(t);
  await t.turntable.pause();
  await t.turntable.resume();
  await t.clock.advance(500);
  await t.turntable.pause();
  await t.clock.advance(5000);
  assert.ok(!t.what().includes('music resumed'));
  assert.ok(!t.what().includes('crackle on') || t.what().lastIndexOf('crackle on') < t.what().lastIndexOf('crackle off'));
  assert.equal(t.turntable.status(), Turntable.STATUS.PAUSED);
});

test('pause and resume do nothing when not playing or not paused', async () => {
  const t = makeTurntable();
  assert.equal(await t.turntable.pause(), false);
  assert.equal(await t.turntable.resume(), false);
  assert.deepEqual(t.what(), []);
});

test('next and previous track scratch, then skip', async () => {
  const t = makeTurntable();
  await startPlaying(t);
  const before = t.events.length;
  await t.turntable.nextTrack();
  await t.turntable.previousTrack();
  assert.deepEqual(t.what().slice(before), ['sound scratch', 'next track', 'sound scratch', 'previous track']);
});

test('next does nothing on the last track, so Spotify never goes past the album', async () => {
  const t = makeTurntable();
  await startPlaying(t);
  t.turntable.device.state = state(TRACKS[2]);
  const before = t.events.length;
  assert.equal(await t.turntable.nextTrack(), false);
  assert.deepEqual(t.what().slice(before), []);
  assert.equal(t.turntable.canSkipForward(state(TRACKS[2])), false);
  assert.equal(t.turntable.canSkipForward(state(TRACKS[1])), true);
});

test('only the album\'s own tracks count as album tracks', async () => {
  const t = makeTurntable();
  await startPlaying(t);
  assert.equal(t.turntable.isAlbumTrack(state(TRACKS[0])), true);
  assert.equal(t.turntable.isAlbumTrack(state('spotify:track:autoplay')), false);
  assert.equal(t.turntable.isAlbumTrack(null), false);
});

test('album time: the album\'s tracks end to end, once they have been read', async () => {
  const t = makeTurntable();
  assert.equal(t.turntable.albumTime(state(TRACKS[1])), null);
  await startPlaying(t);
  assert.deepEqual(t.turntable.albumTime(state(TRACKS[1], { position: 30000 })), { elapsedSeconds: 90, totalSeconds: 180 });
  const relinked = state('spotify:track:elsewhere');
  relinked.track_window.current_track.linked_from = { uri: TRACKS[2] };
  assert.deepEqual(t.turntable.albumTime(relinked), { elapsedSeconds: 120, totalSeconds: 180 });
  assert.equal(t.turntable.albumTime(state('spotify:track:autoplay')), null);
  assert.equal(t.turntable.albumTime(null), null);
});

test('album time is forgotten when another album starts, and a track of unknown length takes no time', async () => {
  const t = makeTurntable();
  await startPlaying(t);
  t.api.seconds = undefined;
  t.turntable.playAlbum(ALBUM);
  assert.equal(t.turntable.albumTime(state(TRACKS[1])), null);
  await settle();
  await t.clock.advance(MUSIC_MS);
  assert.deepEqual(t.turntable.albumTime(state(TRACKS[2], { position: 5000 })), { elapsedSeconds: 0, totalSeconds: 0 });
});

test('album time is forgotten when Spotify will not start the album', async () => {
  const t = makeTurntable();
  t.api.accepts = false;
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(SOUND_MS);
  assert.notEqual(t.turntable.albumTime(state(TRACKS[0])), null, 'known while the needle drops');
  await t.clock.advance(3500);
  await settle();
  assert.equal(t.turntable.albumTime(state(TRACKS[0])), null);
});

test('a bad arm timing falls back to the shipped times, with a warning; strict raises', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const options = { needleDropDelayMs: 500, settingsWaitMs: 1000, scratchOnNext: true, scratchOnPrevious: true };
  const turntable = new Turntable({ ...options, armTiming: { lowerSeconds: 1 } });
  assert.equal(turntable.armTiming, ArmTiming.FALLBACK);
  assert.equal(warn.mock.callCount(), 1);
  assert.match(warn.mock.calls[0].arguments[0], /armTiming/);
  assert.throws(() => new Turntable({ ...options, armTiming: null, strict: true }), /armTiming/);
  assert.equal(new Turntable({ ...options, armTiming: ARM_TIMING }).armTiming, ARM_TIMING);
});

test('the volume sets the music and the sounds together', async () => {
  const t = makeTurntable();
  await t.turntable.setVolume(0.3);
  assert.deepEqual(t.what(), ['sounds volume 0.3', 'music volume 0.3']);
});

test('choosing another album while one plays pauses it first, then drops the needle again', async () => {
  const t = makeTurntable();
  await startPlaying(t);
  const before = t.events.length;
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(SOUND_MS);
  assert.deepEqual(t.what().slice(before), ['crackle off', 'music paused', 'needle lowering', 'sound drop']);
});

test('a player that does not connect is a problem, and the turntable goes idle', async () => {
  const t = makeTurntable();
  t.device.connectsTo = null;
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(10000);
  assert.deepEqual(t.problems, [Turntable.PROBLEM.PLAYER_NOT_READY]);
  assert.equal(t.turntable.status(), Turntable.STATUS.IDLE);
  assert.ok(!t.what().includes('sound drop'));
});

test('an album whose tracks cannot be read is a problem, and nothing plays', async () => {
  const t = makeTurntable();
  t.api.tracks = [];
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(10000);
  assert.deepEqual(t.problems, [Turntable.PROBLEM.ALBUM_UNAVAILABLE]);
  assert.ok(!t.what().includes('sound drop'));
});

test('the music starts at the album\'s first playable track', async () => {
  const t = makeTurntable();
  t.api.tracks = ['spotify:track:b', 'spotify:track:c'];   // the first track cannot be played
  await startPlaying(t);
  assert.equal(t.api.startedAt, 'spotify:track:b');
});

test('an album Spotify will not start stops everything and is reported', async () => {
  const t = makeTurntable();
  t.api.accepts = false;
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(MUSIC_MS);
  await settle();
  assert.equal(t.turntable.status(), Turntable.STATUS.IDLE);
  assert.deepEqual(t.problems, [Turntable.PROBLEM.ALBUM_REFUSED]);
  assert.equal(t.what().filter((w) => w.startsWith('crackle')).at(-1), 'crackle off');
  assert.equal(t.what().filter((w) => w.startsWith('needle')).at(-1), 'needle lifting');
  t.device.state = state(TRACKS[2], { position: 59900 });
  await t.clock.advance(10000);
  assert.equal(t.what().filter((w) => w.startsWith('sound')).length, 1);   // the drop only: no lift
});

test('a refusal for an album already replaced by another is ignored', async () => {
  const t = makeTurntable();
  let refuse;
  t.api.playAlbum = () => new Promise((resolve) => { refuse = () => resolve(false); });
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(MUSIC_MS);
  t.api.playAlbum = async () => true;
  t.turntable.playAlbum(ALBUM);
  await settle();
  refuse();
  await settle();
  assert.deepEqual(t.problems, []);
  assert.equal(t.turntable.status(), Turntable.STATUS.STARTING);
});

test('a refusal that arrives after the crackle started stops it, and the album end is not watched', async () => {
  const t = makeTurntable();
  let refuse;
  t.api.playAlbum = () => new Promise((resolve) => { refuse = () => resolve(false); });
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(MUSIC_MS);
  assert.equal(t.what().at(-1), 'crackle on');
  refuse();
  await settle();
  assert.equal(t.what().filter((w) => w.startsWith('crackle')).at(-1), 'crackle off');
  t.guard.update(state(TRACKS[2], { position: 0, duration: 60000 }));
  await t.clock.advance(70000);
  assert.ok(!t.what().includes('music paused'));
  assert.ok(!t.what().includes('sound lift'));
});

test('the first playable track\'s name is known while the needle drops, and the listeners hear of it', async () => {
  const t = makeTurntable();
  t.api.tracks = ['spotify:track:b', 'spotify:track:c'];
  const told = [];
  t.turntable.onChange((status) => told.push([status, t.turntable.firstTrack()]));
  assert.deepEqual(t.turntable.firstTrack(), { name: '', artist: '' });
  t.turntable.playAlbum(ALBUM);
  await settle();
  assert.equal(t.turntable.status(), Turntable.STATUS.STARTING);
  assert.deepEqual(told.at(-1), [Turntable.STATUS.STARTING,
    { name: 'name of spotify:track:b', artist: 'artist of spotify:track:b' }]);
  assert.deepEqual(told[0], [Turntable.STATUS.STARTING, { name: '', artist: '' }]);
  t.turntable.firstTrack().name = 'changed';
  assert.equal(t.turntable.firstTrack().name, 'name of spotify:track:b');   // a copy
});
