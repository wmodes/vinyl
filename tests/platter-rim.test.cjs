/**
 * Tests for PlatterRim, through its public interface, on small made-up deck pictures.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
const PlatterRim = require('../js/platter-rim.js');

const SIZE = 121;
const CENTER = 60;
const DOTS = 36;   // round the dotted ring: one every 10°

/** A grey picture with a ring of white dots at radius 30 on black, between radii 26 and 34. */
function deckPicture() {
  const pixels = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const r = Math.hypot(x - CENTER, y - CENTER);
      let deg = Math.atan2(y - CENTER, x - CENTER) * 180 / Math.PI;
      if (deg < 0) { deg += 360; }
      const nearest = Math.round(deg / 10) * 10;
      const dot = Math.hypot(r * Math.cos(deg * Math.PI / 180) - 30 * Math.cos(nearest * Math.PI / 180),
        r * Math.sin(deg * Math.PI / 180) - 30 * Math.sin(nearest * Math.PI / 180)) < 2;
      const value = r >= 26 && r <= 34 ? (dot ? 255 : 0) : 128;
      pixels.set([value, value, value, 255], (y * SIZE + x) * 4);
    }
  }
  return pixels;
}

function makeRim(strobe = {}) {
  return new PlatterRim({
    centerPx: [CENTER, CENTER], radiiPx: [20, 40], blurDeg: 20, blurSpeedPercent: [10, 30], featherPx: 2,
    samplesPerTurn: 720,
    strobe: { rowRadiiPx: [28, 32], centerDeg: 90, rowDots: DOTS, frozenDots: 1, streakDots: 2, ...strobe },
    strict: true,
  });
}

const at = (pixels, x, y) => Array.from(pixels.slice((y * SIZE + x) * 4, (y * SIZE + x) * 4 + 4));
/** The pixel at a radius and angle from the middle. */
const polarAt = (pixels, r, deg) => at(pixels, Math.round(CENTER + r * Math.cos(deg * Math.PI / 180)),
  Math.round(CENTER + r * Math.sin(deg * Math.PI / 180)));

test('both copies are clear outside the rim and solid inside it, away from its soft edges', () => {
  const { turning, blurred } = makeRim().render(deckPicture(), SIZE, SIZE);
  for (const copy of [turning, blurred]) {
    assert.equal(at(copy, CENTER, CENTER)[3], 0, 'middle');
    assert.equal(at(copy, 0, 0)[3], 0, 'corner');
    assert.equal(polarAt(copy, 30, 0)[3], 255, 'on the rim');
    assert.ok(polarAt(copy, 20.5, 45)[3] < 255, 'soft inner edge');
  }
});

test('the turning copy is the rim as the picture has it', () => {
  const picture = deckPicture();
  const { turning } = makeRim().render(picture, SIZE, SIZE);
  for (const deg of [0, 5, 10, 200]) {
    assert.deepEqual(polarAt(turning, 30, deg).slice(0, 3), polarAt(picture, 30, deg).slice(0, 3));
  }
});

test('the blurred copy streaks the dots into an even ring', () => {
  const picture = deckPicture();
  const { blurred } = makeRim().render(picture, SIZE, SIZE);
  // Away from the strobe (at 90°), dot and gap come out alike; in the picture they are 255 and 0.
  const dot = polarAt(blurred, 30, 270)[0];
  const gap = polarAt(blurred, 30, 275)[0];
  assert.equal(polarAt(picture, 30, 270)[0], 255);
  assert.equal(polarAt(picture, 30, 275)[0], 0);
  assert.ok(Math.abs(dot - gap) < 30, `dot ${dot} and gap ${gap} should be close`);
  assert.ok(dot > 10 && dot < 200, 'the streak is the dots averaged with the gaps');
});

test('a plain rim stays as it is when blurred', () => {
  const plain = new Uint8ClampedArray(SIZE * SIZE * 4).fill(90);
  const { blurred } = makeRim().render(plain, SIZE, SIZE);
  assert.deepEqual(polarAt(blurred, 30, 123).slice(0, 3), [90, 90, 90]);
});

test('under the strobe the middle dots stay sharp; the next ones streak more each dot out', () => {
  const picture = deckPicture();
  const { blurred } = makeRim().render(picture, SIZE, SIZE);
  // Frozen: the dot at the lamp's middle (90°) and one each side (80°, 100°).
  for (const deg of [80, 90, 100]) {
    assert.deepEqual(polarAt(blurred, 30, deg).slice(0, 3), polarAt(picture, 30, deg).slice(0, 3), `${deg}°`);
  }
  // Streaking: 2 and 3 dots out are dimmer than sharp; past the streak dots, as the rest.
  const twoOut = polarAt(blurred, 30, 110)[0];
  const threeOut = polarAt(blurred, 30, 120)[0];
  const farOut = polarAt(blurred, 30, 140)[0];
  assert.ok(twoOut < 255 && twoOut > threeOut, `2 out ${twoOut}, 3 out ${threeOut}`);
  assert.ok(Math.abs(farOut - polarAt(blurred, 30, 270)[0]) < 30, 'past the streak dots, the full streak');
});

test('streakOf: 0 for the frozen dots, rising one dot at a time to 1, wrapping round', () => {
  const rim = makeRim({ centerDeg: 5 });
  assert.equal(rim.streakOf(5), 0);
  assert.equal(rim.streakOf(15), 0, 'one dot out is frozen');
  assert.equal(rim.streakOf(355), 0, 'one dot the other way, across 0°');
  assert.ok(Math.abs(rim.streakOf(25) - 0.25) < 1e-9, 'two dots out: half a dot into a two-dot streak');
  assert.equal(rim.streakOf(45), 1);
  assert.equal(rim.streakOf(185), 1);
});

test('frameAt: no blur slow, all blur fast, a straight ramp between', () => {
  const rim = makeRim();
  assert.equal(rim.frameAt(0, 0, 0).blur, 0);
  assert.equal(rim.frameAt(0, 0.1, 0).blur, 0);
  assert.ok(Math.abs(rim.frameAt(0, 0.2, 0).blur - 0.5) < 1e-9);
  assert.equal(rim.frameAt(0, 0.3, 0).blur, 1);
  assert.equal(rim.frameAt(0, 1, 0).blur, 1);
});

test('frameAt: the turning copy turns with the platter, and comes to rest as the picture has it', () => {
  const rim = makeRim();
  assert.equal(rim.frameAt(0, 0, 0).turnDeg, 0);
  assert.equal(rim.frameAt(3, 0.05, 0).turnDeg, 3, 'slow: turns with the platter');
  // At full speed it is aimed to stop square: from 200°, 90° more to go.
  assert.equal(rim.frameAt(200, 1, 90).turnDeg, -90);
  assert.equal(rim.frameAt(250, 0.2, 40).turnDeg, -40, 'slowing, the aim is kept');
  assert.equal(rim.frameAt(290, 0, 0).turnDeg, 0, 'stopped where it was aimed: as the picture');
});

test('bad pixels leave both copies clear, with a warning', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { turning, blurred } = makeRim().render(new Uint8ClampedArray(10), SIZE, SIZE);
  assert.equal(warn.mock.callCount(), 1);
  assert.ok(turning.every((v) => v === 0) && blurred.every((v) => v === 0));
});

test('bad settings take their fallbacks with a warning, or raise when strict', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  new PlatterRim({ centerPx: [1], radiiPx: [5, 4], blurDeg: -1, blurSpeedPercent: [30, 10], featherPx: 99, samplesPerTurn: 1, strobe: null });
  assert.ok(warn.mock.callCount() >= 6);
  assert.throws(() => new PlatterRim({ centerPx: [1], radiiPx: [1, 2], blurDeg: 1, blurSpeedPercent: [1, 2], featherPx: 1, samplesPerTurn: 720, strobe: {}, strict: true }), TypeError);
});
