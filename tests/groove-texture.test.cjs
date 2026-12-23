/**
 * Tests for GrooveTexture, through its public interface, with a canvas context that records
 * what is drawn.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const GrooveTexture = require('../js/groove-texture.js');

/** A 2D context that keeps each stroked arc with its color and width. */
function recordingContext() {
  const arcs = [];
  let path = null;
  const context = {
    lineWidth: 0,
    strokeStyle: '',
    beginPath() { path = null; },
    arc(x, y, r, from, to) { path = { x, y, r, from, to }; },
    stroke() { arcs.push({ ...path, color: context.strokeStyle, width: context.lineWidth }); },
  };
  return { context, arcs };
}

const GROOVES = { centerPx: 50, radiiPx: [10, 20], spacingPx: 2, darkestPercent: 40, arcDeg: [10, 30] };

test('rings from the inner to the outer radius, spacing apart, each closing its full circle', () => {
  const { context, arcs } = recordingContext();
  GrooveTexture.draw(context, GROOVES);
  const radii = [...new Set(arcs.map((a) => a.r))];
  assert.deepEqual(radii, [10, 12, 14, 16, 18, 20]);
  for (const r of radii) {
    const ring = arcs.filter((a) => a.r === r);
    const turned = ring.reduce((sum, a) => sum + (a.to - a.from), 0);
    assert.ok(Math.abs(turned - 2 * Math.PI) < 1e-9, `ring ${r} closes`);
    ring.slice(1).forEach((a, i) => assert.equal(a.from, ring[i].to, 'arcs follow one another'));
  }
  assert.ok(arcs.every((a) => a.x === 50 && a.y === 50 && a.width === 2));
});

test('arcs span between the shortest and longest, the last cut to close the ring', () => {
  const { context, arcs } = recordingContext();
  GrooveTexture.draw(context, GROOVES);
  const deg = (a) => (a.to - a.from) * 180 / Math.PI;
  const byRing = Object.groupBy(arcs, (a) => a.r);
  for (const ring of Object.values(byRing)) {
    ring.slice(0, -1).forEach((a) => assert.ok(deg(a) >= 10 - 1e-9 && deg(a) <= 30 + 1e-9));
    assert.ok(deg(ring.at(-1)) <= 30 + 1e-9);
  }
});

test('brightness runs from white down to darkestPercent darker', () => {
  const draw = (randomValue) => {
    const { context, arcs } = recordingContext();
    GrooveTexture.draw(context, { ...GROOVES, radiiPx: [10, 10] }, () => randomValue);
    return arcs[0].color;
  };
  assert.equal(draw(0), 'rgb(255,255,255)');
  assert.equal(draw(0.999999), `rgb(${Math.round(255 * 0.6)},${Math.round(255 * 0.6)},${Math.round(255 * 0.6)})`);
});
