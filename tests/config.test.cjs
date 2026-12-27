/**
 * Tests for the settings (js/config.js) and VinylSettingsChecker.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
globalThis.SideMark = require('../js/side-mark.js');
const { VINYL_SETTINGS, VinylSettingsChecker } = require('../js/config.js');

const D = VinylSettingsChecker.DEFAULTS;
const SIMPLE_KEYS = Object.keys(D).filter((k) => !['greetings', 'sounds', 'messages'].includes(k));

/** The labels as checked: each piece of a side mark has its italic and align, set or not. */
const filledIn = (labels) => labels.map((label) => ({
  ...label, sideMark: label.sideMark.map((piece) => ({ italic: false, align: 'middle', ...piece })),
}));

test('the shipped settings have every setting and check without a warning', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const checked = VinylSettingsChecker.check(VINYL_SETTINGS);
  assert.deepEqual(Object.keys(VINYL_SETTINGS).sort(), Object.keys(D).sort());
  assert.deepEqual(Object.keys(checked).sort(), Object.keys(D).sort());
  assert.equal(warn.mock.callCount(), 0);
  for (const key of SIMPLE_KEYS) {
    assert.deepEqual(checked[key], key === 'turntableLabels' ? filledIn(VINYL_SETTINGS[key]) : VINYL_SETTINGS[key], key);
  }
  assert.ok(Object.isFrozen(checked));
});

test('missing settings take their defaults, each with a warning', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const checked = VinylSettingsChecker.check({});
  for (const key of SIMPLE_KEYS) {
    assert.deepEqual(checked[key], D[key], key);
  }
  assert.deepEqual(checked.greetings, D.greetings);
  assert.deepEqual(checked.messages, D.messages);
  assert.ok(warn.mock.callCount() >= SIMPLE_KEYS.length);
});

test('a setting of the wrong type takes its default, with a warning naming it', (t) => {
  for (const key of SIMPLE_KEYS) {
    const warn = t.mock.method(console, 'warn', () => {});
    const checked = VinylSettingsChecker.check({ ...VINYL_SETTINGS, [key]: { wrong: true } });
    assert.deepEqual(checked[key], D[key], key);
    assert.equal(warn.mock.callCount(), 1, key);
    assert.match(warn.mock.calls[0].arguments[0], new RegExp(key));
    warn.mock.restore();
  }
});

test('numbers out of range take their defaults', (t) => {
  t.mock.method(console, 'warn', () => {});
  const checked = VinylSettingsChecker.check({
    ...VINYL_SETTINGS, searchResultLimit: 51, startVolumePercent: 101, needleDropDelaySeconds: -1,
    debugLogMaxLines: 5, progressRefreshMilliseconds: 10,
  });
  assert.equal(checked.searchResultLimit, D.searchResultLimit);
  assert.equal(checked.startVolumePercent, D.startVolumePercent);
  assert.equal(checked.needleDropDelaySeconds, D.needleDropDelaySeconds);
  assert.equal(checked.debugLogMaxLines, D.debugLogMaxLines);
  assert.equal(checked.progressRefreshMilliseconds, D.progressRefreshMilliseconds);
});

test('label settings out of range, or zones upside down, take their defaults', (t) => {
  t.mock.method(console, 'warn', () => {});
  const checked = VinylSettingsChecker.check({
    ...VINYL_SETTINGS, labelDiameterPx: 1104, labelCopyrightZonePx: [126, 114], labelDetailsZonePx: [112, 46],
  });
  assert.equal(checked.labelDiameterPx, D.labelDiameterPx);
  assert.deepEqual(checked.labelCopyrightZonePx, D.labelCopyrightZonePx);
  assert.deepEqual(checked.labelDetailsZonePx, D.labelDetailsZonePx);
  assert.equal(VinylSettingsChecker.check({ ...VINYL_SETTINGS, labelDiameterPx: 1103 }).labelDiameterPx, 1103);
});

test('a Start/Stop button that is not four numbers in range takes its default', (t) => {
  t.mock.method(console, 'warn', () => {});
  for (const bad of [[38, 1103, 152], [38, 1103, 152, 121, 5], [38, 1103, -1, 121]]) {
    const checked = VinylSettingsChecker.check({ ...VINYL_SETTINGS, turntableStartStopButtonPx: bad });
    assert.deepEqual(checked.turntableStartStopButtonPx, D.turntableStartStopButtonPx, String(bad));
  }
});

test('arm settings out of range take their defaults', (t) => {
  t.mock.method(console, 'warn', () => {});
  const checked = VinylSettingsChecker.check({
    ...VINYL_SETTINGS, armLiftedGrowPercent: 21, armFirstGrooveDeg: -181, armLastGrooveDeg: 181,
    armLiftSeconds: -0.1, armLowerSeconds: 10.1, armQuickLowerSeconds: 10.1, armSwingSeconds: -1, armHoverSeconds: 11,
  });
  for (const key of ['armLiftedGrowPercent', 'armFirstGrooveDeg', 'armLastGrooveDeg', 'armLiftSeconds',
    'armLowerSeconds', 'armQuickLowerSeconds', 'armSwingSeconds', 'armHoverSeconds']) {
    assert.equal(checked[key], D[key], key);
  }
  assert.equal(VinylSettingsChecker.check({ ...VINYL_SETTINGS, armLiftedGrowPercent: 20 }).armLiftedGrowPercent, 20);
});

test('record-changing settings out of range take their defaults', (t) => {
  t.mock.method(console, 'warn', () => {});
  const checked = VinylSettingsChecker.check({
    ...VINYL_SETTINGS, recordHandLiftSeconds: 10.5, recordLiftedGrowPercent: 21, recordCarriedPastEdgePx: 1001,
    recordTurnEyeDistancePx: 100001, recordTurnAxisDeg: 91,
  });
  for (const key of ['recordHandLiftSeconds', 'recordLiftedGrowPercent', 'recordCarriedPastEdgePx', 'recordTurnEyeDistancePx', 'recordTurnAxisDeg']) {
    assert.equal(checked[key], D[key], key);
  }
  const below = VinylSettingsChecker.check({ ...VINYL_SETTINGS, recordHandLiftSeconds: -0.1, recordLiftedGrowPercent: -1, recordCarriedPastEdgePx: -1,
    recordTurnEyeDistancePx: 1499, recordTurnAxisDeg: -91 });
  for (const key of ['recordHandLiftSeconds', 'recordLiftedGrowPercent', 'recordCarriedPastEdgePx', 'recordTurnEyeDistancePx', 'recordTurnAxisDeg']) {
    assert.equal(below[key], D[key], key);
  }
});

test('the record sounds keep their cues, and one missing a cue is dropped with a warning', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const unload = { file: 'u.wav', volumePercent: 100, recordLiftsSeconds: 0.2, recordGoneSeconds: 0.75, recordSleevedSeconds: 1.4 };
  const load = { file: 'l.wav', volumePercent: 100, recordAppearsSeconds: 0.45, recordLandsSeconds: 1 };
  const flip = { file: 'f.wav', volumePercent: 100, recordLiftsSeconds: 0.2, recordLandsSeconds: 1.8 };
  const checked = VinylSettingsChecker.check({
    ...VINYL_SETTINGS,
    sounds: {
      ...VINYL_SETTINGS.sounds,
      recordFlip: [flip, { ...flip, file: 'g.wav', recordLiftsSeconds: undefined }, { ...flip, file: 'h.wav', recordLandsSeconds: undefined }],
      recordUnload: [unload, { ...unload, file: 'v.wav', recordGoneSeconds: undefined }],
      recordLoad: [load, { ...load, file: 'm.wav', recordLandsSeconds: undefined }],
    },
  });
  assert.deepEqual(checked.sounds.recordUnload, [{ ...unload, playFromSeconds: 0 }]);
  assert.deepEqual(checked.sounds.recordLoad, [{ ...load, playFromSeconds: 0 }]);
  const warned = warn.mock.calls.map((c) => c.arguments[0]).join('\n');
  assert.deepEqual(checked.sounds.recordFlip, [{ ...flip, playFromSeconds: 0 }]);
  assert.match(warned, /recordFlip\[1\]\.recordLiftsSeconds/);
  assert.match(warned, /recordFlip\[2\]\.recordLandsSeconds/);
  assert.match(warned, /recordUnload\[1\]\.recordGoneSeconds/);
  assert.match(warned, /recordLoad\[1\]\.recordLandsSeconds/);
});

test('bad labels are dropped, each with a warning naming it; none left means the defaults', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const piece = {
    text: 'Side {side}', atPx: [1, 2], sizePx: 9, weight: 500, font: 'Futura', ink: '#5d2a00', italic: false, align: 'left',
  };
  const good = {
    image: 'img/x.png', topInk: '#ffffff', bottomInk: '#000000', sideNumbering: 'I', sideMark: [piece],
  };
  const some = VinylSettingsChecker.check({
    ...VINYL_SETTINGS,
    turntableLabels: [good, { ...good, image: '' }, { ...good, topInk: 'red' }, { ...good, bottomInk: '#fff' }, null,
      { ...good, sideNumbering: 'x' }, { ...good, sideMark: [{ ...piece, ink: 'red' }] }],
  });
  assert.deepEqual(some.turntableLabels, [good]);
  assert.ok(Object.isFrozen(some.turntableLabels) && Object.isFrozen(some.turntableLabels[0]));
  const named = warn.mock.calls.map((c) => c.arguments[0]).join(' | ');
  for (const where of ['[1].image', '[2].topInk', '[3].bottomInk', '[4].image', '[5] sideNumbering', '[6] sideMark[0].ink']) {
    assert.ok(named.includes(`turntableLabels${where}`), where);
  }
  const none = VinylSettingsChecker.check({ ...VINYL_SETTINGS, turntableLabels: [] });
  assert.deepEqual(none.turntableLabels, D.turntableLabels);
});

test('bad greetings are dropped with a warning; none left means the defaults', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const some = VinylSettingsChecker.check({
    ...VINYL_SETTINGS,
    greetings: [{ beforeHour: 12, text: 'Hi' }, { beforeHour: 25, text: 'x' }, { text: 'y' }, { beforeHour: 20, text: ' ' }],
  });
  assert.deepEqual(some.greetings, [{ beforeHour: 12, text: 'Hi' }]);
  const none = VinylSettingsChecker.check({ ...VINYL_SETTINGS, greetings: 'hello' });
  assert.deepEqual(none.greetings, D.greetings);
  assert.equal(warn.mock.callCount(), 2);
});

test('a sound variant without a file or with a bad cue is dropped, with a warning', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const checked = VinylSettingsChecker.check({
    ...VINYL_SETTINGS,
    sounds: {
      ...VINYL_SETTINGS.sounds,
      needleLift: [
        { file: 'a.wav', volumePercent: 100, needleUpSeconds: 6 },
        { file: 'b.wav', volumePercent: 100, needleUpSeconds: 61 },
        { volumePercent: 100, needleUpSeconds: 6 },
        { file: 'c.wav', volumePercent: 100 },
      ],
    },
  });
  assert.deepEqual(checked.sounds.needleLift.map((v) => v.file), ['a.wav']);
  assert.equal(warn.mock.callCount(), 3);
});

test('a needle drop needs the moment the needle lands', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const drop = { file: 'd.wav', volumePercent: 100, needleLandsSeconds: 0.4, musicStartsSeconds: 3, crackleStartsSeconds: 3 };
  const checked = VinylSettingsChecker.check({
    ...VINYL_SETTINGS,
    sounds: { ...VINYL_SETTINGS.sounds, needleDrop: [drop, { ...drop, file: 'e.wav', needleLandsSeconds: undefined }] },
  });
  assert.deepEqual(checked.sounds.needleDrop, [{ ...drop, playFromSeconds: 0 }]);
  assert.match(warn.mock.calls[0].arguments[0], /needleDrop\[1\]\.needleLandsSeconds/);
  assert.equal(D.sounds.needleDrop[0].needleLandsSeconds, 0.4);
});

test('a missing volume is 100 (with a warning) and a missing start point is 0 (optional); bad ones fall back', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const checked = VinylSettingsChecker.check({
    ...VINYL_SETTINGS,
    sounds: {
      ...VINYL_SETTINGS.sounds,
      scratch: [{ file: 'a.wav' }, { file: 'b.wav', volumePercent: 401, playFromSeconds: -1 }],
    },
  });
  assert.deepEqual(checked.sounds.scratch.map((v) => [v.volumePercent, v.playFromSeconds]), [[100, 0], [100, 0]]);
  assert.equal(warn.mock.callCount(), 3);   // a.wav's missing volume, b.wav's volume and start point
});

test('a kind of sound with no usable variants takes its defaults, with a warning', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const checked = VinylSettingsChecker.check({ ...VINYL_SETTINGS, sounds: { ...VINYL_SETTINGS.sounds, crackle: [] } });
  assert.deepEqual(checked.sounds.crackle, D.sounds.crackle);
  assert.equal(warn.mock.callCount(), 1);
  const none = VinylSettingsChecker.check({ ...VINYL_SETTINGS, sounds: null });
  assert.deepEqual(Object.keys(none.sounds).sort(), Object.keys(D.sounds).sort());
});

test('a missing or blank message takes its default', (t) => {
  t.mock.method(console, 'warn', () => {});
  const checked = VinylSettingsChecker.check({
    ...VINYL_SETTINGS, messages: { ...VINYL_SETTINGS.messages, playbackError: ' ', clickToPlay: undefined },
  });
  assert.equal(checked.messages.playbackError, D.messages.playbackError);
  assert.equal(checked.messages.clickToPlay, D.messages.clickToPlay);
  assert.equal(checked.messages.premiumRequired, VINYL_SETTINGS.messages.premiumRequired);
});

test('the waits for outside control: from 0 to 10 seconds', (t) => {
  t.mock.method(console, 'warn', () => {});
  for (const [key, fallback] of [['outsidePauseWaitSeconds', 0.2], ['outsideResumeWaitSeconds', 0]]) {
    const wait = (value) => VinylSettingsChecker.check({ ...VINYL_SETTINGS, [key]: value })[key];
    assert.deepEqual([wait(0), wait(2.5), wait(10)], [0, 2.5, 10]);
    assert.deepEqual([wait(-0.1), wait(10.1), wait('x')], [fallback, fallback, fallback]);
  }
});
