/**
 * Tests for SoundEffects, through its public interface, with a fake Web Audio context.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
const SoundEffects = require('../js/sound-effects.js');

/** A stand-in for the browser's AudioContext that records what is played. */
class FakeAudioContext {
  constructor() {
    this.state = 'suspended';
    this.destination = { name: 'speakers' };
    this.sources = [];
    this.resumes = 0;
    FakeAudioContext.last = this;
  }

  resume() { this.resumes += 1; this.state = 'running'; return Promise.resolve(); }

  async decodeAudioData(bytes) { return { decodedFrom: bytes }; }

  createGain() {
    return { gain: { value: 1 }, connect(target) { this.target = target; } };
  }

  createBufferSource() {
    const source = {
      connect(target) { source.target = target; },
      start(when, offset) { source.started = { when, offset }; },
      stop() { source.stopped = true; },
    };
    this.sources.push(source);
    return source;
  }
}

const SOUNDS = {
  needleDrop: [{ file: 'drop.wav', volumePercent: 100, playFromSeconds: 0, musicStartsSeconds: 3 }],
  needleLift: [{ file: 'lift.wav', volumePercent: 150, playFromSeconds: 2, needleUpSeconds: 6 }],
  crackle: [{ file: 'crackle.wav', volumePercent: 50, playFromSeconds: 0 }],
  scratch: [
    { file: 'scratch-a.wav', volumePercent: 100, playFromSeconds: 0 },
    { file: 'scratch-b.wav', volumePercent: 100, playFromSeconds: 0 },
  ],
};

/** Sound effects with every file loaded (except those named in missing). */
async function makeSounds({ sounds = SOUNDS, missing = [], random = () => 0, volume } = {}) {
  const fetched = [];
  const effects = new SoundEffects({
    sounds,
    AudioContextClass: FakeAudioContext,
    volume,
    random,
    fetchFn: async (file) => {
      fetched.push(file);
      return { ok: !missing.includes(file), status: 404, arrayBuffer: async () => `bytes of ${file}` };
    },
  });
  await effects.load();
  const heard = [];
  effects.onSound((action, file) => heard.push(`${action} ${file}`));
  return { effects, fetched, heard, context: FakeAudioContext.last };
}

test('load fetches each file once', async () => {
  const sounds = { ...SOUNDS, crackle: [SOUNDS.crackle[0], SOUNDS.crackle[0]] };
  const { fetched } = await makeSounds({ sounds });
  assert.deepEqual(fetched.sort(), ['crackle.wav', 'drop.wav', 'lift.wav', 'scratch-a.wav', 'scratch-b.wav']);
});

test('a variant plays its file at its volume, through the master volume, from its start point', async () => {
  const { effects, context, heard } = await makeSounds({ volume: 0.5 });
  assert.equal(effects.play(SOUNDS.needleLift[0]), true);
  const source = context.sources.at(-1);
  assert.deepEqual(source.buffer, { decodedFrom: 'bytes of lift.wav' });
  assert.equal(source.loop, false);
  assert.equal(source.target.gain.value, 1.5);
  assert.equal(source.target.target.gain.value, 0.5);
  assert.equal(source.target.target.target, context.destination);
  assert.deepEqual(source.started, { when: 0, offset: 2 });
  assert.deepEqual(heard, ['start lift.wav']);
});

test('setVolume changes the master volume of all sounds; a bad volume is refused', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { effects, context } = await makeSounds();
  effects.play(SOUNDS.needleDrop[0]);
  const master = context.sources.at(-1).target.target;
  effects.setVolume(0.25);
  assert.equal(master.gain.value, 0.25);
  effects.setVolume(7);
  assert.equal(master.gain.value, 0.25);
  assert.equal(warn.mock.callCount(), 1);
});

test('a file that did not load stays silent, with a warning at load', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { effects, context } = await makeSounds({ missing: ['drop.wav'] });
  assert.equal(warn.mock.callCount(), 1);
  assert.equal(warn.mock.calls[0].arguments[0], 'SoundEffects: drop.wav could not be loaded (status 404); it will be silent.');
  assert.equal(effects.play(SOUNDS.needleDrop[0]), false);
  assert.equal(effects.play(null), false);
  assert.equal(context.sources.length, 0);
});

test('choose picks a variant at random, and null for a kind with none', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  let roll = 0;
  const { effects } = await makeSounds({ random: () => roll });
  assert.equal(effects.choose('scratch').file, 'scratch-a.wav');
  roll = 0.99;
  assert.equal(effects.choose('scratch').file, 'scratch-b.wav');
  assert.equal(effects.choose('nothing'), null);
  assert.equal(warn.mock.callCount(), 1);
});

test('unlock resumes a suspended context, once', async () => {
  const { effects, context } = await makeSounds();
  effects.unlock();
  effects.unlock();
  assert.equal(context.resumes, 1);
});

test('the crackle loops while the turntable wants it and the listener has it on', async () => {
  const { effects, context, heard } = await makeSounds();
  effects.startCrackle();
  effects.startCrackle();
  assert.equal(context.sources.length, 1);
  const crackle = context.sources[0];
  assert.equal(crackle.loop, true);
  effects.setCrackleEnabled(false);
  assert.equal(crackle.stopped, true);
  assert.equal(effects.isCrackleEnabled(), false);
  effects.setCrackleEnabled(true);
  assert.equal(context.sources.length, 2);
  effects.stopCrackle();
  assert.equal(context.sources[1].stopped, true);
  assert.deepEqual(heard, ['start crackle.wav', 'stop crackle', 'start crackle.wav', 'stop crackle']);
});

test('stopping the crackle stops a needle-drop sound still playing, but not other sounds', async () => {
  const { effects, context, heard } = await makeSounds();
  effects.play(effects.choose('needleDrop'));
  effects.play(effects.choose('needleLift'));
  effects.startCrackle();
  const [drop, lift, crackle] = context.sources;
  effects.stopCrackle();
  assert.equal(drop.stopped, true);
  assert.equal(crackle.stopped, true);
  assert.equal(lift.stopped, undefined);
  effects.stopCrackle();   // stopped once only
  assert.deepEqual(heard, ['start drop.wav', 'start lift.wav', 'start crackle.wav', 'stop crackle', 'stop drop.wav']);
});

test('a needle-drop sound that has played to its end is not stopped again', async () => {
  const { effects, context, heard } = await makeSounds();
  effects.play(effects.choose('needleDrop'));
  const first = context.sources[0];
  effects.play(effects.choose('needleDrop'));
  const second = context.sources[1];
  first.onended();   // the earlier drop's end does not forget the later one
  effects.stopCrackle();
  assert.equal(second.stopped, true);
  effects.play(effects.choose('needleDrop'));
  context.sources[2].onended();
  effects.stopCrackle();
  assert.equal(context.sources[2].stopped, undefined);
  assert.deepEqual(heard, ['start drop.wav', 'start drop.wav', 'stop drop.wav', 'start drop.wav']);
});

test('the listener turning the crackle on does not start it between albums', async () => {
  const { effects, context } = await makeSounds();
  effects.setCrackleEnabled(false);
  effects.setCrackleEnabled(true);
  assert.equal(context.sources.length, 0);
});

test('a bad crackle switch value turns it on, with a warning', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { effects } = await makeSounds();
  effects.setCrackleEnabled(false);
  effects.setCrackleEnabled('off');
  assert.equal(effects.isCrackleEnabled(), true);
  assert.equal(warn.mock.callCount(), 1);
});
