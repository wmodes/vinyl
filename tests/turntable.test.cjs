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
globalThis.MusicWatcher = require('../js/music-watcher.js');
globalThis.AlbumTimeline = require('../js/album-timeline.js');
globalThis.SideDivider = require('../js/side-divider.js');
globalThis.AlbumSides = require('../js/album-sides.js');
globalThis.ArmTiming = require('../js/arm-timing.js');
const Turntable = require('../js/turntable.js');

const ALBUM = new Album({ id: '1234567890abcdefghijkl', name: 'Closing Time', artist: 'Tom Waits' });
const TRACKS = ['spotify:track:a', 'spotify:track:b', 'spotify:track:c'];
const VARIANTS = {
  needleDrop: { file: 'drop', needleLandsSeconds: 0.4, musicStartsSeconds: 3.5, crackleStartsSeconds: 3.5 },
  needleLift: { file: 'lift', playFromSeconds: 3, needleUpSeconds: 6.6 },
  scratch: { file: 'scratch' },
};

const OTHER_ALBUM = new Album({ id: 'zyxwvutsrqponmlkjihgfe', name: 'Rain Dogs', artist: 'Tom Waits' });
// The record-changing sounds, used only by the tests that change records.
const RECORD_VARIANTS = {
  recordUnload: { file: 'unload', recordLiftsSeconds: 0.2, recordGoneSeconds: 1.0, recordSleevedSeconds: 1.4 },
  recordLoad: { file: 'load', recordAppearsSeconds: 0.45, recordLandsSeconds: 1.0 },
  recordFlip: { file: 'flip', recordLiftsSeconds: 0.2, recordLandsSeconds: 1.8 },
};
const ARM_TIMING = new ArmTiming({ liftSeconds: 0.4, lowerSeconds: 1, quickLowerSeconds: 0.15, swingSeconds: 1.2, hoverSeconds: 0.4 });
// From choosing an album (set up at once here): the arm cues (lift and swing, 1.6 s), the needle
// is lowered (1 s) with the drop sound started 0.6 s in so its thump (0.4 s) comes as it lands,
// and the music starts 3.5 s into the sound.
const DROP_MS = 1600;
const SOUND_MS = DROP_MS + 600;
const MUSIC_MS = SOUND_MS + 3500;

// Every track on one side, for the tests that aren't about changing sides.
const ONE_SIDE = { divide: (songs) => [songs] };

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
function makeTurntable({ recordSounds = false, recordVariants = RECORD_VARIANTS, platterSpinUpSeconds = 0.5, divider = ONE_SIDE } = {}) {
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
    playAlbum: async (albumId, deviceId, firstTrackUri, positionMs) => {
      log('music starts');
      api.startedAtMs = positionMs;
      api.startedAt = firstTrackUri;
      return api.accepts;
    },
    accepts: true,                 // what playAlbum answers; false when Spotify refuses
  };
  const sounds = {
    unlock: () => {},
    choose: (kind) => VARIANTS[kind] || (recordSounds && recordVariants[kind]) || null,
    play: (variant) => { if (!variant) { return false; } log(`sound ${variant.file}`); return true; },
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
    onEnd: (reason, trackUris) => turntable.albumEnded(reason, trackUris),
    schedule: (fn, ms) => clock.schedule(fn, ms),
    cancel: (t) => clock.cancel(t),
  });
  const watcher = new MusicWatcher({
    pauseSettleMs: 1000,
    resumeSettleMs: 200,
    onChange: (playing) => turntable.musicChanged(playing),
    now: () => clock.now,
    schedule: (fn, ms) => clock.schedule(fn, ms),
    cancel: (t) => clock.cancel(t),
  });
  turntable = new Turntable({
    device, api, guard, watcher, settingsKeeper, sounds,
    armTiming: ARM_TIMING,
    divider,
    platterSpinUpSeconds,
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
  turntable.onPlatter((move) => log(`platter ${move}`));
  const records = [];
  turntable.onRecord((move, detail) => { log(`record ${move}`); records.push({ move, ...detail }); });
  const what = () => events.map((e) => e.what);
  const at = (name) => (events.filter((e) => e.what === name).at(-1) || {}).at;   // the latest
  const hear = (s) => { guard.update(s); watcher.update(s); };   // a player report, as the app wires it
  return { turntable, guard, hear, clock, events, what, at, device, api, problems, records };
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
  assert.equal(t.at('needle goingHome') - start, 59500 + 3600, 'the needle rides the run-out until then');
  assert.equal(t.turntable.status(), Turntable.STATUS.ENDED);
});

test('leaving the album some other way stops the crackle at once, with no lift', async () => {
  const t = makeTurntable();
  await startPlaying(t);
  const start = t.clock.now;
  t.guard.update(state('spotify:track:autoplay'));
  await settle();
  assert.equal(t.at('crackle off') - start, 0);
  assert.equal(t.at('needle goingHome') - start, 0);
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

test('Start/Stop while playing lifts the needle, then stops the platter once the arm is up', async () => {
  const t = makeTurntable();
  await startPlaying(t);
  const before = t.events.length;
  const pressed = t.turntable.startStop();
  assert.equal(t.turntable.status(), Turntable.STATUS.PAUSED);
  assert.equal(await pressed, true);
  assert.deepEqual(t.what().slice(before), ['crackle off', 'needle lifting', 'music paused']);
  const liftedAt = t.clock.now;
  await t.clock.advance(1000);
  assert.equal(t.at('platter stopping'), liftedAt + 400, 'the arm\'s lift time');
  assert.deepEqual(t.what().slice(before + 3), ['platter stopping']);
});

test('Start/Stop again starts the platter, and the needle is lowered once it is up to speed', async () => {
  const t = makeTurntable();
  await startPlaying(t);
  await t.turntable.startStop();
  await t.clock.advance(1000);
  const before = t.events.length;
  const pressedAt = t.clock.now;
  assert.equal(await t.turntable.startStop(), true);
  assert.deepEqual(t.what().slice(before), ['platter starting']);
  assert.equal(t.turntable.status(), Turntable.STATUS.PAUSED, 'until the needle goes down');
  await t.clock.advance(3000);
  assert.equal(t.at('needle lowering'), pressedAt + 500, 'the platter\'s spin-up time');
  assert.equal(t.at('music resumed'), pressedAt + 500 + 1000, 'as the needle lands');
  assert.deepEqual(t.what().slice(before), ['platter starting', 'needle lowering', 'crackle on', 'music resumed']);
  assert.equal(t.turntable.status(), Turntable.STATUS.PLAYING);
});

test('resume after Start/Stop starts the platter first: the needle never goes down on a still record', async () => {
  const t = makeTurntable();
  await startPlaying(t);
  await t.turntable.startStop();
  await t.clock.advance(1000);
  const before = t.events.length;
  const pressedAt = t.clock.now;
  assert.equal(await t.turntable.resume(), true);
  await t.clock.advance(3000);
  assert.deepEqual(t.what().slice(before), ['platter starting', 'needle lowering', 'crackle on', 'music resumed']);
  assert.equal(t.at('needle lowering'), pressedAt + 500);
});

test('Start/Stop while paused stops only the platter; pressed during its spin-up, it stops it again', async () => {
  const t = makeTurntable();
  await startPlaying(t);
  await t.turntable.pause();
  let before = t.events.length;
  assert.equal(await t.turntable.startStop(), true);
  assert.deepEqual(t.what().slice(before), ['platter stopping']);
  await t.turntable.startStop();   // starts it
  await t.clock.advance(200);
  before = t.events.length;
  await t.turntable.startStop();   // before it is up to speed
  await t.clock.advance(5000);
  assert.deepEqual(t.what().slice(before), ['platter stopping'], 'the needle stays up');
  assert.equal(t.turntable.status(), Turntable.STATUS.PAUSED);
});

test('pause and resume leave the platter turning, as the cue lever does', async () => {
  const t = makeTurntable();
  await startPlaying(t);
  await t.turntable.pause();
  await t.turntable.resume();
  await t.clock.advance(5000);
  assert.ok(!t.what().some((w) => w.startsWith('platter')));
});

test('a new album after Start/Stop has the platter turning again from its cue', async () => {
  const t = makeTurntable();
  await startPlaying(t);
  await t.turntable.startStop();
  await t.clock.advance(1000);
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(20000);
  assert.equal(t.turntable.status(), Turntable.STATUS.PLAYING);
  const before = t.events.length;
  await t.turntable.pause();
  await t.turntable.resume();
  assert.deepEqual(t.what().slice(before), ['crackle off', 'needle lifting', 'music paused', 'needle lowering']);
});

test('Start/Stop does nothing with no album playing', async () => {
  const t = makeTurntable();
  assert.equal(await t.turntable.startStop(), false);
  t.turntable.playAlbum(ALBUM);
  await settle();
  assert.equal(await t.turntable.startStop(), false, 'while the album is starting');
  await t.clock.advance(5000);
  assert.ok(!t.what().some((w) => w.startsWith('platter')));
});

test('a bad platter spin-up time falls back to the default, with a warning', async (context) => {
  const warn = context.mock.method(console, 'warn', () => {});
  const t = makeTurntable({ platterSpinUpSeconds: -1 });
  assert.equal(warn.mock.callCount(), 1);
  assert.match(warn.mock.calls[0].arguments[0], /platterSpinUpSeconds/);
  await startPlaying(t);
  await t.turntable.startStop();
  await t.clock.advance(1000);
  const pressedAt = t.clock.now;
  await t.turntable.startStop();
  await t.clock.advance(3000);
  assert.equal(t.at('needle lowering'), pressedAt + 500);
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

test('side time: the album\'s tracks end to end, once they have been read', async () => {
  const t = makeTurntable();
  assert.equal(t.turntable.sideTime(state(TRACKS[1])), null);
  await startPlaying(t);
  assert.deepEqual(t.turntable.sideTime(state(TRACKS[1], { position: 30000 })), { elapsedSeconds: 90, totalSeconds: 180 });
  const relinked = state('spotify:track:elsewhere');
  relinked.track_window.current_track.linked_from = { uri: TRACKS[2] };
  assert.deepEqual(t.turntable.sideTime(relinked), { elapsedSeconds: 120, totalSeconds: 180 });
  assert.equal(t.turntable.sideTime(state('spotify:track:autoplay')), null);
  assert.equal(t.turntable.sideTime(null), null);
});

test('side time is forgotten when another album starts, and a track of unknown length takes no time', async () => {
  const t = makeTurntable();
  await startPlaying(t);
  t.api.seconds = undefined;
  t.turntable.playAlbum(ALBUM);
  assert.equal(t.turntable.sideTime(state(TRACKS[1])), null);
  await settle();
  await t.clock.advance(MUSIC_MS);
  assert.deepEqual(t.turntable.sideTime(state(TRACKS[2], { position: 5000 })), { elapsedSeconds: 0, totalSeconds: 0 });
});

test('side time is forgotten when Spotify will not start the album', async () => {
  const t = makeTurntable();
  t.api.accepts = false;
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(SOUND_MS);
  assert.notEqual(t.turntable.sideTime(state(TRACKS[0])), null, 'known while the needle drops');
  await t.clock.advance(3500);
  await settle();
  assert.equal(t.turntable.sideTime(state(TRACKS[0])), null);
});

test('a bad arm timing falls back to the shipped times, with a warning; strict raises', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const options = {
    divider: ONE_SIDE,
    platterSpinUpSeconds: 0.5, needleDropDelayMs: 500, settingsWaitMs: 1000, scratchOnNext: true, scratchOnPrevious: true,
  };
  const turntable = new Turntable({ ...options, armTiming: { lowerSeconds: 1 } });
  assert.equal(turntable.armTiming, ArmTiming.FALLBACK);
  assert.equal(warn.mock.callCount(), 1);
  assert.match(warn.mock.calls[0].arguments[0], /armTiming/);
  assert.throws(() => new Turntable({ ...options, armTiming: null, strict: true }), /armTiming/);
  assert.equal(new Turntable({ ...options, armTiming: ARM_TIMING }).armTiming, ARM_TIMING);
});

test('the first record onto an empty platter: the loading sound only, then the arm cues', async () => {
  const t = makeTurntable({ recordSounds: true });
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(10000);
  assert.equal(t.at('sound load'), 0);
  assert.equal(t.at('record putOn'), 450);
  assert.deepEqual(t.records, [{ move: 'putOn', album: ALBUM, side: 1, seconds: 0.55 }]);
  assert.equal(t.at('needle cueing'), 1000, 'once the record is set down');
  assert.equal(t.at('needle lowering'), 2600);
  assert.ok(!t.what().includes('sound unload'));
});

test('another album\'s record: the arm goes home, the record comes off, the new one goes on', async () => {
  const t = makeTurntable({ recordSounds: true });
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(10000);
  const start = t.clock.now;
  const before = t.records.length;
  t.turntable.playAlbum(OTHER_ALBUM);
  await settle();
  await t.clock.advance(10000);
  const since = (what) => t.at(what) - start;
  assert.equal(since('needle goingHome'), 0);
  assert.equal(since('sound unload'), 2000, 'once the arm has cleared the record');
  assert.equal(since('record takenOff'), 2200);
  assert.equal(since('sound load'), 3400, 'once the old record is in its sleeve');
  assert.equal(since('record putOn'), 3850);
  assert.equal(since('needle cueing'), 4400);
  assert.equal(since('needle lowering'), 6000);
  assert.deepEqual(t.records.slice(before), [
    { move: 'takenOff', seconds: 0.8 }, { move: 'putOn', album: OTHER_ALBUM, side: 1, seconds: 0.55 },
  ]);
});

test('with the arm already home, the record comes off at once', async () => {
  const t = makeTurntable({ recordSounds: true });
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(10000);
  assert.equal(t.turntable.status(), Turntable.STATUS.PLAYING);
  await t.turntable.albumEnded(AlbumEndGuard.REASON.LEFT_THE_ALBUM);   // the arm goes home
  const start = t.clock.now;
  const homes = t.what().filter((w) => w === 'needle goingHome').length;
  t.turntable.playAlbum(OTHER_ALBUM);
  await settle();
  await t.clock.advance(10000);
  assert.equal(t.at('sound unload') - start, 0);
  assert.equal(t.what().filter((w) => w === 'needle goingHome').length, homes, 'not sent home again');
});

test('the same album again keeps its record on: no record sounds', async () => {
  const t = makeTurntable({ recordSounds: true });
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(10000);
  const before = t.events.length;
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(10000);
  const after = t.what().slice(before);
  assert.ok(!after.includes('sound unload') && !after.includes('sound load'));
  assert.ok(!after.some((w) => w.startsWith('record')));
  assert.equal(after.filter((w) => w === 'needle cueing').length, 1);
});

test('an album given up while its record goes on: the record still goes on, the arm stays home', async () => {
  const t = makeTurntable({ recordSounds: true });
  t.device.connectsTo = null;
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(10000);
  assert.deepEqual(t.problems, [Turntable.PROBLEM.PLAYER_NOT_READY]);
  assert.deepEqual(t.records.map((r) => r.move), ['putOn']);
  assert.ok(!t.what().includes('needle cueing'));
});

test('another album chosen before the record came off: the first record is still on, so it stays', async () => {
  const t = makeTurntable({ recordSounds: true });
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(10000);
  t.turntable.playAlbum(OTHER_ALBUM);
  await settle();
  await t.clock.advance(1000);                // the arm on its way home
  const before = t.events.length;
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(10000);
  const after = t.what().slice(before);
  assert.ok(!after.includes('sound unload'));
  assert.ok(after.includes('needle cueing'));
  assert.ok(after.includes('needle lowering'));
});

test('another album chosen after the record came off: the new one just goes on', async () => {
  const t = makeTurntable({ recordSounds: true });
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(10000);
  t.turntable.playAlbum(OTHER_ALBUM);
  await settle();
  await t.clock.advance(2500);                // the old record lifted off
  const before = t.records.length;
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(10000);
  assert.deepEqual(t.records.slice(before), [{ move: 'putOn', album: ALBUM, side: 1, seconds: 0.55 }]);
});

test('record cues out of order are taken in order: nothing waits on an earlier cue', async () => {
  const t = makeTurntable({
    recordSounds: true,
    recordVariants: {
      recordUnload: { file: 'unload', recordLiftsSeconds: 0.5, recordGoneSeconds: 0.2, recordSleevedSeconds: 0.1 },
      recordLoad: { file: 'load', recordAppearsSeconds: 0.6, recordLandsSeconds: 0.3 },
    },
  });
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(10000);
  const start = t.clock.now;
  const before = t.records.length;
  t.turntable.playAlbum(OTHER_ALBUM);
  await settle();
  await t.clock.advance(10000);
  const since = (what) => t.at(what) - start;
  assert.equal(since('sound unload'), 2000);
  assert.equal(since('record takenOff'), 2500);
  assert.equal(since('sound load'), 2500, 'in its sleeve no earlier than it lifted');
  assert.equal(since('record putOn'), 3100);
  assert.equal(since('needle cueing'), 3100, 'set down no earlier than it appeared');
  assert.deepEqual(t.records.slice(before), [
    { move: 'takenOff', seconds: 0 }, { move: 'putOn', album: OTHER_ALBUM, side: 1, seconds: 0 },
  ]);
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
  // The same album's record stays on: the arm cues back over the first groove at once.
  assert.deepEqual(t.what().slice(before), ['crackle off', 'needle cueing', 'music paused', 'needle lowering', 'sound drop']);
  assert.equal(t.at('needle lowering') - t.at('needle cueing'), 1600);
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
  assert.equal(t.what().filter((w) => w.startsWith('needle')).at(-1), 'needle goingHome');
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

//
// Sides: a double album, two one-minute tracks to a side.
//
const DOUBLE = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((letter) => `spotify:track:${letter}`);
const TWO_A_SIDE = {
  divide: (songs) => songs.reduce((sides, song, i) => {
    if (i % 2 === 0) { sides.push([]); }
    sides.at(-1).push(song);
    return sides;
  }, []),
};
// From a side's end to the needle coming up out of the run-out, and from there to the arm clear.
const RUN_OUT_MS = 3600;
const CLEAR_MS = 2000;
// From the new side being ready on the platter (the arm's cue) to its music.
const CUE_TO_MUSIC_MS = MUSIC_MS;

/** A turntable playing the double album, just started on side one. */
async function playDouble() {
  const t = makeTurntable({ recordSounds: true, divider: TWO_A_SIDE });
  t.api.tracks = DOUBLE;
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(10000);
  assert.equal(t.turntable.status(), Turntable.STATUS.PLAYING);
  t.api.startedAt = null;
  return t;
}

/** Play a side's last track out, and note when its music stopped. */
async function playOut(t, uri) {
  t.guard.update(state(uri, { position: 59000 }));   // the guard stops it 500 ms on
  await t.clock.advance(500);
  t.endedAt = t.clock.now;
  t.since = (what) => t.at(what) - t.endedAt;
}

test('the end of a side: run-out, arm home, the record turned over, and the next side plays', async () => {
  const t = await playDouble();
  const before = t.records.length;
  await playOut(t, DOUBLE[1]);
  assert.equal(t.since('music paused'), 0);
  assert.equal(t.turntable.status(), Turntable.STATUS.STARTING);
  assert.equal(t.turntable.firstTrack().name, `name of ${DOUBLE[2]}`, 'the track the needle will drop on');
  await t.clock.advance(20000);
  assert.equal(t.since('sound lift'), 0);
  assert.equal(t.since('crackle off'), RUN_OUT_MS);
  assert.equal(t.since('needle goingHome'), RUN_OUT_MS);
  assert.equal(t.since('sound flip'), RUN_OUT_MS + CLEAR_MS, 'once the arm has cleared the record');
  assert.equal(t.since('record turnedOver'), RUN_OUT_MS + CLEAR_MS + 200);
  assert.equal(t.since('needle cueing'), RUN_OUT_MS + CLEAR_MS + 1800, 'once the record is down');
  assert.equal(t.since('music starts'), RUN_OUT_MS + CLEAR_MS + 1800 + CUE_TO_MUSIC_MS);
  assert.equal(t.since('crackle on'), t.since('music starts'));
  assert.equal(t.api.startedAt, DOUBLE[2]);
  assert.deepEqual(t.records.slice(before), [{ move: 'turnedOver', side: 2, seconds: 1.6 }]);
  assert.equal(t.turntable.status(), Turntable.STATUS.PLAYING);
});

test('after both sides of a record, the album\'s next record goes on', async () => {
  const t = await playDouble();
  await playOut(t, DOUBLE[1]);
  await t.clock.advance(20000);
  const before = t.records.length;
  await playOut(t, DOUBLE[3]);
  await t.clock.advance(20000);
  assert.equal(t.since('sound unload'), RUN_OUT_MS + CLEAR_MS);
  assert.deepEqual(t.records.slice(before), [
    { move: 'takenOff', seconds: 0.8 }, { move: 'putOn', album: ALBUM, side: 3, seconds: 0.55 },
  ]);
  assert.equal(t.api.startedAt, DOUBLE[4]);
});

test('a double plays all four sides, then ends', async () => {
  const t = await playDouble();
  for (const last of [1, 3, 5]) {
    await playOut(t, DOUBLE[last]);
    await t.clock.advance(20000);
    assert.equal(t.turntable.status(), Turntable.STATUS.PLAYING);
    assert.equal(t.api.startedAt, DOUBLE[last + 1]);
  }
  await playOut(t, DOUBLE[7]);
  await t.clock.advance(20000);
  assert.equal(t.turntable.status(), Turntable.STATUS.ENDED);
  assert.deepEqual(t.records.map((r) => [r.move, r.side]), [
    ['putOn', 1], ['turnedOver', 2], ['takenOff', undefined], ['putOn', 3], ['turnedOver', 4],
  ]);
});

test('side time and album tracks are those of the side that is up', async () => {
  const t = await playDouble();
  assert.deepEqual(t.turntable.sideTime(state(DOUBLE[1], { position: 30000 })), { elapsedSeconds: 90, totalSeconds: 120 });
  assert.equal(t.turntable.sideTime(state(DOUBLE[2])), null);
  await playOut(t, DOUBLE[1]);
  await t.clock.advance(20000);
  assert.deepEqual(t.turntable.sideTime(state(DOUBLE[2], { position: 30000 })), { elapsedSeconds: 30, totalSeconds: 120 });
  assert.equal(t.turntable.isAlbumTrack(state(DOUBLE[2])), true);
  assert.equal(t.turntable.isAlbumTrack(state(DOUBLE[1])), false);
});

test('next on a side\'s last track lifts the needle at once and changes the side', async () => {
  const t = await playDouble();
  t.device.state = state(DOUBLE[1]);
  assert.equal(t.turntable.canSkipForward(t.device.state), true);
  const start = t.clock.now;
  const before = t.events.length;
  assert.equal(await t.turntable.nextTrack(), true);
  await t.clock.advance(20000);
  const what = t.what().slice(before);
  assert.ok(!what.includes('sound lift') && !what.includes('sound scratch') && !what.includes('next track'));
  assert.equal(t.at('music paused'), start);
  assert.equal(t.at('crackle off'), start);
  assert.equal(t.at('needle goingHome'), start);
  assert.equal(t.at('sound flip'), start + CLEAR_MS);
  assert.equal(t.api.startedAt, DOUBLE[2]);
});

test('next does nothing on the last side\'s last track', async () => {
  const t = await playDouble();
  for (const last of [1, 3, 5]) {
    await playOut(t, DOUBLE[last]);
    await t.clock.advance(20000);
  }
  assert.equal(t.turntable.canSkipForward(state(DOUBLE[6])), true);
  t.device.state = state(DOUBLE[7]);
  assert.equal(t.turntable.canSkipForward(t.device.state), false);
  assert.equal(await t.turntable.nextTrack(), false);
  assert.equal(t.turntable.status(), Turntable.STATUS.PLAYING);
});

test('previous on a later side\'s first track starts it again; elsewhere it goes back a track', async () => {
  const t = await playDouble();
  t.device.state = state(DOUBLE[0]);
  await t.turntable.previousTrack();
  assert.equal(t.api.startedAt, null, 'the album\'s first track is left to Spotify');
  await playOut(t, DOUBLE[1]);
  await t.clock.advance(20000);
  t.api.startedAt = null;
  t.device.state = state(DOUBLE[2]);
  const before = t.events.length;
  await t.turntable.previousTrack();
  assert.equal(t.api.startedAt, DOUBLE[2]);
  assert.ok(!t.what().slice(before).includes('previous track'));
  t.device.state = state(DOUBLE[3]);
  await t.turntable.previousTrack();
  assert.equal(t.what().at(-1), 'previous track');
});

test('an album skipped to another side from outside the page: that side is put up, with no run-out', async () => {
  const t = await playDouble();
  const before = t.events.length;
  t.guard.update(state(DOUBLE[5]));
  await settle();
  assert.equal(t.at('needle goingHome'), t.clock.now);
  await t.clock.advance(20000);
  assert.ok(!t.what().slice(before).includes('sound lift'));
  assert.equal(t.records.at(-1).side, 3);
  assert.equal(t.api.startedAt, DOUBLE[4], 'from the side\'s start');
  assert.equal(t.turntable.status(), Turntable.STATUS.PLAYING);
});

test('other music on a double ends the album, as on any other', async () => {
  const t = await playDouble();
  t.guard.update(state('spotify:track:autoplay'));
  await settle();
  assert.equal(t.turntable.status(), Turntable.STATUS.ENDED);
});

test('Spotify playing on while the side is changed is stopped, and changes nothing else', async () => {
  const t = await playDouble();
  await playOut(t, DOUBLE[1]);
  const pauses = () => t.what().filter((w) => w === 'music paused').length;
  const paused = pauses();
  t.guard.update(state(DOUBLE[2]));                       // the pause did not hold
  assert.equal(pauses(), paused + 1);
  t.guard.update(state(DOUBLE[1], { position: 59600 }));  // or the old track was started again
  await t.clock.advance(20000);
  assert.equal(t.what().filter((w) => w === 'sound flip').length, 1);
  assert.equal(t.since('music starts'), RUN_OUT_MS + CLEAR_MS + 1800 + CUE_TO_MUSIC_MS);
  assert.equal(t.api.startedAt, DOUBLE[2]);
});

test('the same album again, with side two up: the record is turned back to side one', async () => {
  const t = await playDouble();
  await playOut(t, DOUBLE[1]);
  await t.clock.advance(20000);
  const before = t.records.length;
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(20000);
  assert.deepEqual(t.records.slice(before).map((r) => [r.move, r.side]), [['turnedOver', 1]]);
  assert.equal(t.api.startedAt, DOUBLE[0]);
});

test('another album chosen while the side is changed: its record goes on instead', async () => {
  for (const ms of [1000, RUN_OUT_MS + 500, RUN_OUT_MS + CLEAR_MS + 100, RUN_OUT_MS + CLEAR_MS + 1000]) {
    const t = await playDouble();
    await playOut(t, DOUBLE[1]);
    await t.clock.advance(ms);
    t.turntable.playAlbum(OTHER_ALBUM);
    await settle();
    await t.clock.advance(30000);
    assert.equal(t.what().filter((w) => w === 'music starts').length, 2, `after ${ms} ms`);
    assert.equal(t.records.at(-1).album, OTHER_ALBUM);
    assert.equal(t.records.at(-1).side, 1);
    assert.equal(t.api.startedAt, DOUBLE[0]);
    await playOut(t, DOUBLE[1]);
    await t.clock.advance(20000);
    assert.deepEqual([t.records.at(-1).move, t.records.at(-1).side], ['turnedOver', 2], 'its own sides change too');
  }
});

test('a flip with no sound to time it by is done at once', async () => {
  const { recordFlip, ...others } = RECORD_VARIANTS;
  const t = makeTurntable({ recordSounds: true, recordVariants: others, divider: TWO_A_SIDE });
  t.api.tracks = DOUBLE;
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(10000);
  await playOut(t, DOUBLE[1]);
  await t.clock.advance(20000);
  assert.deepEqual(t.records.at(-1), { move: 'turnedOver', side: 2, seconds: 0 });
  assert.equal(t.since('needle cueing'), RUN_OUT_MS + CLEAR_MS);
});

test('Spotify refusing the next side is reported, and the turntable goes idle', async () => {
  const t = await playDouble();
  t.api.accepts = false;
  await playOut(t, DOUBLE[1]);
  await t.clock.advance(20000);
  assert.deepEqual(t.problems, [Turntable.PROBLEM.ALBUM_REFUSED]);
  assert.equal(t.turntable.status(), Turntable.STATUS.IDLE);
  assert.equal(t.turntable.firstTrack().name, '');
});

test('a bad divider falls back to one side, with a warning; strict raises', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const options = {
    armTiming: ARM_TIMING, platterSpinUpSeconds: 0.5, needleDropDelayMs: 500, settingsWaitMs: 1000, scratchOnNext: true, scratchOnPrevious: true,
  };
  const turntable = new Turntable({ ...options, divider: {} });
  assert.match(warn.mock.calls[0].arguments[0], /divider/);
  assert.deepEqual(turntable.divider.divide(['a', 'b']), [['a', 'b']]);
  assert.throws(() => new Turntable({ ...options, strict: true }), /divider/);
});

test('other music while an album is being put on ends it, even one chosen while a side was changed', async () => {
  const fresh = makeTurntable({ recordSounds: true, divider: TWO_A_SIDE });
  fresh.turntable.playAlbum(ALBUM);
  const midChange = await playDouble();
  await playOut(midChange, DOUBLE[1]);
  await midChange.clock.advance(1000);
  midChange.turntable.playAlbum(OTHER_ALBUM);
  for (const t of [fresh, midChange]) {
    await settle();
    await t.clock.advance(300);
    assert.equal(t.turntable.status(), Turntable.STATUS.STARTING);
    t.guard.update(state('spotify:track:autoplay'));
    await settle();
    assert.equal(t.turntable.status(), Turntable.STATUS.ENDED);
  }
});

test('a flip whose cues are out of order takes no time, never less', async () => {
  const flip = { file: 'flip', recordLiftsSeconds: 1, recordLandsSeconds: 0.4 };
  const t = makeTurntable({ recordSounds: true, recordVariants: { ...RECORD_VARIANTS, recordFlip: flip }, divider: TWO_A_SIDE });
  t.api.tracks = DOUBLE;
  t.turntable.playAlbum(ALBUM);
  await settle();
  await t.clock.advance(10000);
  await playOut(t, DOUBLE[1]);
  await t.clock.advance(20000);
  assert.deepEqual(t.records.at(-1), { move: 'turnedOver', side: 2, seconds: 0 });
  assert.equal(t.since('needle cueing'), t.since('record turnedOver'));
});

test('with no album read yet there is nothing to skip past, and an end is just an end', async () => {
  const t = makeTurntable();
  assert.equal(t.turntable.canSkipForward(null), true);
  await t.turntable.albumEnded(AlbumEndGuard.REASON.LEFT_THE_ALBUM, ['x']);
  assert.equal(t.turntable.status(), Turntable.STATUS.ENDED);
});

test('next, then pause before the player has answered: the pause wins', async () => {
  const t = await playDouble();
  t.device.state = state(DOUBLE[1]);
  const skipping = t.turntable.nextTrack();
  t.turntable.pause();
  assert.equal(await skipping, false);
  await t.clock.advance(20000);
  assert.equal(t.turntable.status(), Turntable.STATUS.PAUSED);
  assert.ok(!t.what().includes('sound flip'));
});

test('a side played out from outside the page while the needle was up: no run-out, and the side changes', async () => {
  const t = await playDouble();
  await t.turntable.pause();
  await playOut(t, DOUBLE[1]);
  await t.clock.advance(20000);
  assert.ok(!t.what().includes('sound lift'));
  assert.equal(t.since('needle goingHome'), 0);
  assert.equal(t.api.startedAt, DOUBLE[2]);
});

test('next while the needle is still coming down on a side\'s last track: the old side does not start up again', async () => {
  const t = await playDouble();
  t.device.state = state(DOUBLE[1]);
  await t.turntable.pause();
  await t.turntable.resume();
  await t.turntable.nextTrack();
  await t.clock.advance(20000);
  assert.ok(!t.what().includes('music resumed'));
  assert.equal(t.api.startedAt, DOUBLE[2]);
});

//
// The music stopped and started from outside the page (the listener's phone).
//

/** The double playing its first track, and heard to be. */
async function playHeard() {
  const t = await playDouble();
  t.hear(state(DOUBLE[0], { position: 1000 }));
  t.before = t.events.length;
  t.new = () => t.what().slice(t.before);
  return t;
}

test('paused from outside: the needle lifts and the crackle stops, with no pause sent', async () => {
  const t = await playHeard();
  t.hear(state(DOUBLE[0], { position: 5000, paused: true }));
  await t.clock.advance(999);
  assert.deepEqual(t.new(), []);
  await t.clock.advance(1);
  assert.deepEqual(t.new(), ['crackle off', 'needle lifting']);
  assert.equal(t.turntable.status(), Turntable.STATUS.PAUSED);
});

test('resumed from outside: the needle comes down and the crackle starts, with no resume sent', async () => {
  const t = await playHeard();
  t.hear(state(DOUBLE[0], { position: 5000, paused: true }));
  await t.clock.advance(2000);
  t.before = t.events.length;
  t.hear(state(DOUBLE[0], { position: 5000 }));
  await t.clock.advance(5000);
  assert.deepEqual(t.new(), ['needle loweringQuickly', 'crackle on'], 'quickly: the music is on already');
  assert.equal(t.at('crackle on') - t.at('needle loweringQuickly'), 150, 'as it lands');
  assert.equal(t.turntable.status(), Turntable.STATUS.PLAYING);
});

test('resumed from outside after Start/Stop: the platter starts first', async () => {
  const t = await playHeard();
  await t.turntable.startStop();
  t.hear(state(DOUBLE[0], { position: 5000, paused: true }));
  await t.clock.advance(3000);
  t.before = t.events.length;
  t.hear(state(DOUBLE[0], { position: 5000 }));
  await t.clock.advance(5000);
  assert.deepEqual(t.new(), ['platter starting', 'needle loweringQuickly', 'crackle on']);
});

test('pause and resume here are not taken for outside ones, however quick', async () => {
  const t = await playHeard();
  await t.turntable.pause();
  t.hear(state(DOUBLE[0], { position: 5000, paused: true }));
  await t.clock.advance(100);
  await t.turntable.resume();
  await t.clock.advance(1500);
  t.hear(state(DOUBLE[0], { position: 5000 }));
  await t.clock.advance(5000);
  assert.deepEqual(t.new(), ['crackle off', 'needle lifting', 'music paused', 'needle lowering', 'crackle on', 'music resumed']);
});

test('gone to another device: the needle lifts; resume brings the music back from where it left', async () => {
  const t = await playHeard();
  t.hear(state(DOUBLE[1], { position: 30000 }));
  await t.clock.advance(2000);
  t.hear(null);
  await t.clock.advance(60000);
  assert.deepEqual(t.new(), ['crackle off', 'needle lifting'], 'and the side does not end meanwhile');
  t.before = t.events.length;
  await t.turntable.resume();
  await t.clock.advance(1000);
  assert.deepEqual(t.new(), ['needle lowering', 'crackle on', 'music starts']);
  assert.equal(t.api.startedAt, DOUBLE[1]);
  assert.equal(t.api.startedAtMs, 32000);
});

test('gone from a track that isn\'t on the side: resume starts the side', async () => {
  const t = await playHeard();
  t.hear(state(DOUBLE[0], { position: 30000, paused: true }));
  await t.clock.advance(2000);
  t.hear(state('spotify:track:other', { position: 9000, paused: true }));
  t.hear(null);
  await t.turntable.resume();
  await t.clock.advance(1000);
  assert.equal(t.api.startedAt, DOUBLE[0]);
  assert.equal(t.api.startedAtMs, 0);
});

test('Spotify refusing to bring the music back is reported', async () => {
  const t = await playHeard();
  t.hear(null);
  await t.clock.advance(1000);
  t.api.accepts = false;
  await t.turntable.resume();
  await t.clock.advance(1000);
  assert.deepEqual(t.problems, [Turntable.PROBLEM.ALBUM_REFUSED]);
  assert.equal(t.turntable.status(), Turntable.STATUS.IDLE);
  assert.equal(t.what().at(-1), 'needle goingHome');
});

test('while a side is changed, the music stopping is the turntable\'s own doing', async () => {
  const t = await playHeard();
  await playOut(t, DOUBLE[1]);
  t.hear(state(DOUBLE[1], { position: 59500, paused: true }));
  await t.clock.advance(20000);
  assert.ok(!t.what().includes('needle lifting'));
  assert.equal(t.api.startedAt, DOUBLE[2]);
  t.hear(state(DOUBLE[2]));
  t.hear(state(DOUBLE[2], { paused: true }));
  await t.clock.advance(1000);
  assert.equal(t.turntable.status(), Turntable.STATUS.PAUSED, 'and on the new side it is watched again');
});

test('a track slow to load after a skip does not lift the needle', async () => {
  for (const skip of ['nextTrack', 'previousTrack']) {
    const t = await playHeard();
    await t.turntable[skip]();
    t.hear(state(DOUBLE[1], { paused: true }));
    await t.clock.advance(3000);
    assert.equal(t.turntable.status(), Turntable.STATUS.PLAYING, skip);
  }
});

test('the music stopping or starting means nothing with no record playing or paused', () => {
  const t = makeTurntable();
  t.turntable.musicChanged(true);
  t.turntable.musicChanged(false);
  assert.deepEqual(t.what(), []);
  assert.equal(t.turntable.status(), Turntable.STATUS.IDLE);
});

test('paused from outside just after a resume here: the needle still lifts', async () => {
  const t = await playHeard();
  await t.turntable.pause();
  t.hear(state(DOUBLE[0], { position: 5000, paused: true }));
  await t.turntable.resume();
  await t.clock.advance(1000);
  t.hear(state(DOUBLE[0], { position: 5000 }));
  await t.clock.advance(100);
  t.hear(state(DOUBLE[0], { position: 5100, paused: true }));
  await t.clock.advance(1000);
  assert.equal(t.turntable.status(), Turntable.STATUS.PAUSED);
});

test('gone to another device before any music was heard here: resume starts the side', async () => {
  const t = await playDouble();
  await t.turntable.pause();
  t.hear(null);
  await t.turntable.resume();
  await t.clock.advance(1000);
  assert.equal(t.api.startedAt, DOUBLE[0]);
  assert.equal(t.api.startedAtMs, 0);
});
