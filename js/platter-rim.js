/**
 * PlatterRim: the platter's rim, spinning, with its strobe dots.
 *
 * Two copies of the rim are made once from the deck picture. The turning copy is the rim as it
 * is, turned with the platter, so the dots travel at low speed. The blurred copy has each pixel
 * averaged along its arc: the dots streaked into rings, the rim's highlights left where the
 * light puts them. The blurred copy is laid over the turning one and shows more as the platter
 * speeds up (frameAt).
 *
 * Under the strobe lamp the 0% row (at 33 1/3 the strobe freezes it) stays as the picture has it
 * in the blurred copy: the dot under the lamp's middle and frozenDots each side of it are sharp,
 * the next streakDots each side streak a little more each, out to the full streak, as the lamp's
 * light falls off.
 *
 * While the dots are all streaks, the turning copy's angle is reset so that, coasting to a stop,
 * it comes to rest just as the picture has it.
 *
 * Usable in the browser as a plain script (defines the global PlatterRim) and in Node for tests
 * (module.exports). Needs the global ValueCheck.
 */
class PlatterRim {
  /**
   * @param {object} options
   * @param {number[]} options.centerPx The rim's middle on the deck picture, [x, y].
   * @param {number[]} options.radiiPx [inner, outer] radius of the rim.
   * @param {number} options.blurDeg The arc each pixel is averaged over: how far a dot streaks.
   * @param {number[]} options.blurSpeedPercent [starts, complete]: the speeds, in percent of full
   *   speed, where the dots start to streak and where they are all streaks.
   * @param {number} options.featherPx Soft edges, so the copies show no seam.
   * @param {number} options.samplesPerTurn How finely each ring is sampled around.
   * @param {object} options.strobe The strobe-lit 0% row: rowRadiiPx ([inner, outer]), centerDeg
   *   (the lamp's middle, degrees clockwise from the right), rowDots (dots round the row),
   *   frozenDots and streakDots (each side of the middle dot).
   * @param {boolean} [options.strict=false] Raise on bad values instead of warning.
   */
  constructor({ centerPx, radiiPx, blurDeg, blurSpeedPercent, featherPx, samplesPerTurn, strobe, strict = false }) {
    const name = (what) => `PlatterRim ${what}`;
    const s = strobe && typeof strobe === 'object' ? strobe : {};
    this.centerPx = ValueCheck.numbers(centerPx, { name: name('centerPx'), min: 0, max: 10000, count: 2, fallback: [0, 0], strict });
    this.radiiPx = ValueCheck.numbers(radiiPx, { name: name('radiiPx'), min: 1, max: 10000, count: 2, rising: true, fallback: [1, 2], strict });
    this.blurDeg = ValueCheck.number(blurDeg, { name: name('blurDeg'), min: 0, max: 360, fallback: 8, strict });
    this.blurSpeedPercent = ValueCheck.numbers(blurSpeedPercent, {
      name: name('blurSpeedPercent'), min: 0, max: 100, count: 2, rising: true, fallback: [8, 30], strict,
    });
    this.featherPx = ValueCheck.number(featherPx, { name: name('featherPx'), min: 0, max: 50, fallback: 2, strict });
    this.samplesPerTurn = ValueCheck.wholeNumber(samplesPerTurn, { name: name('samplesPerTurn'), min: 360, max: 65536, fallback: 4096, strict });
    this.strobe = Object.freeze({
      rowRadiiPx: ValueCheck.numbers(s.rowRadiiPx, { name: name('strobe rowRadiiPx'), min: 1, max: 10000, count: 2, rising: true, fallback: [1, 2], strict }),
      centerDeg: ValueCheck.number(s.centerDeg, { name: name('strobe centerDeg'), min: 0, max: 360, fallback: 0, strict }),
      rowDots: ValueCheck.wholeNumber(s.rowDots, { name: name('strobe rowDots'), min: 1, max: 10000, fallback: 180, strict }),
      frozenDots: ValueCheck.wholeNumber(s.frozenDots, { name: name('strobe frozenDots'), min: 0, max: 100, fallback: 0, strict }),
      streakDots: ValueCheck.wholeNumber(s.streakDots, { name: name('strobe streakDots'), min: 1, max: 100, fallback: 1, strict }),
    });
    this.angleOffset = 0;   // the turning copy's angle is the platter's less this
  }

  /**
   * Make the two copies of the rim from the deck picture's pixels. Outside the rim both are
   * clear.
   *
   * @param {Uint8ClampedArray} pixels The deck picture, RGBA, row by row.
   * @param {number} width
   * @param {number} height
   * @returns {{turning: Uint8ClampedArray, blurred: Uint8ClampedArray}} RGBA, the picture's size.
   */
  render(pixels, width, height) {
    const turning = new Uint8ClampedArray(width * height * 4);
    const blurred = new Uint8ClampedArray(width * height * 4);
    if (!pixels || pixels.length !== width * height * 4) {
      console.warn('PlatterRim render: the picture\'s pixels do not match its size; the rim is left as it is.');
      return { turning, blurred };
    }
    const [cx, cy] = this.centerPx;
    const [r0, r1] = this.radiiPx;
    const steps = this.samplesPerTurn;
    const rows = Math.ceil(r1 - r0) + 3;
    const polar = this.ringsOf(pixels, width, height, rows);
    const span = Math.max(1, Math.round(steps * this.blurDeg / 360));
    const even = this.streakRings(polar, rows, () => span);
    const [s0, s1] = this.strobe.rowRadiiPx;
    const feather = this.featherPx;
    const strobeRows = (row) => {
      const r = r0 - 1 + row;
      return r >= s0 - feather - 1 && r <= s1 + feather + 1;
    };
    const strobed = this.streakRings(polar, rows, (row, deg) => (strobeRows(row) ? Math.max(1, Math.round(this.streakOf(deg) * span)) : span));
    const ramp = (from, to, x) => (from === to ? (x >= to ? 1 : 0) : Math.min(1, Math.max(0, (x - from) / (to - from))));
    for (let y = Math.max(0, Math.floor(cy - r1 - 1)); y <= Math.min(height - 1, Math.ceil(cy + r1 + 1)); y += 1) {
      for (let x = Math.max(0, Math.floor(cx - r1 - 1)); x <= Math.min(width - 1, Math.ceil(cx + r1 + 1)); x += 1) {
        const r = Math.hypot(x - cx, y - cy);
        if (r < r0 || r > r1) {
          continue;
        }
        let deg = Math.atan2(y - cy, x - cx) * 180 / Math.PI;
        if (deg < 0) {
          deg += 360;
        }
        const kf = deg / 360 * steps;
        const rf = r - (r0 - 1);
        const k0 = Math.floor(kf);
        const fk = kf - k0;
        const ro = Math.floor(rf);
        const fr = rf - ro;
        const o = (y * width + x) * 4;
        const inRow = Math.min(ramp(s0 - feather, s0, r), ramp(s1 + feather, s1, r));
        const frozen = this.streakOf(deg) === 0;
        for (let c = 0; c < 3; c += 1) {
          const sample = (rings) => {
            const at = (rr, kk) => rings[(Math.min(rows - 1, rr) * steps + (kk % steps)) * 3 + c];
            return (at(ro, k0) * (1 - fk) + at(ro, k0 + 1) * fk) * (1 - fr) + (at(ro + 1, k0) * (1 - fk) + at(ro + 1, k0 + 1) * fk) * fr;
          };
          const plain = sample(even);
          const lit = frozen ? pixels[o + c] : sample(strobed);
          blurred[o + c] = inRow === 0 ? plain : plain * (1 - inRow) + lit * inRow;
          turning[o + c] = pixels[o + c];
        }
        const edge = Math.min(ramp(r0, r0 + feather, r), ramp(r1, r1 - feather, r));
        blurred[o + 3] = Math.round(255 * edge);
        turning[o + 3] = Math.round(255 * edge);
      }
    }
    return { turning, blurred };
  }

  /**
   * How the rim looks this frame.
   *
   * @param {number} angleDeg The platter's angle.
   * @param {number} speedFraction The platter's speed, 0 (stopped) to 1 (full).
   * @param {number} stoppingDeg How far the platter would still turn if its motor stopped now.
   * @returns {{blur: number, turnDeg: number}} How much of the blurred copy shows (0 to 1), and
   *   the turning copy's angle.
   */
  frameAt(angleDeg, speedFraction, stoppingDeg) {
    const angle = Number.isFinite(angleDeg) ? angleDeg : 0;
    const speed = Number.isFinite(speedFraction) ? speedFraction : 0;
    const [from, all] = this.blurSpeedPercent;
    const blur = Math.min(1, Math.max(0, (100 * speed - from) / (all - from)));
    if (blur === 1) {
      // Unseen under the streaks: aim the turning copy to stop where the picture has it.
      this.angleOffset = angle + (Number.isFinite(stoppingDeg) ? stoppingDeg : 0);
    }
    return { blur, turnDeg: angle - this.angleOffset };
  }

  /**
   * How much a strobe-row pixel at this angle streaks: 0 for the frozen dots, then a little more
   * each dot out, to 1 (the full streak).
   *
   * @param {number} deg
   * @returns {number}
   */
  streakOf(deg) {
    const { centerDeg, rowDots, frozenDots, streakDots } = this.strobe;
    let away = Math.abs(deg - centerDeg) % 360;
    away = Math.min(away, 360 - away);
    const dotsAway = away / (360 / rowDots);
    return Math.min(1, Math.max(0, (dotsAway - frozenDots - 0.5) / streakDots));
  }

  /**
   * Sample the rim into rings: one row per pixel of radius (from a pixel inside the rim to one
   * outside), samplesPerTurn samples around, RGB, bilinear.
   *
   * @param {Uint8ClampedArray} pixels
   * @param {number} width
   * @param {number} height
   * @param {number} rows
   * @returns {Float32Array}
   */
  ringsOf(pixels, width, height, rows) {
    const [cx, cy] = this.centerPx;
    const steps = this.samplesPerTurn;
    const polar = new Float32Array(rows * steps * 3);
    const px = (xx, yy, c) => pixels[(Math.min(height - 1, Math.max(0, yy)) * width + Math.min(width - 1, Math.max(0, xx))) * 4 + c];
    for (let row = 0; row < rows; row += 1) {
      const r = this.radiiPx[0] - 1 + row;
      for (let k = 0; k < steps; k += 1) {
        const a = 2 * Math.PI * k / steps;
        const x = cx + r * Math.cos(a);
        const y = cy + r * Math.sin(a);
        const x0 = Math.floor(x);
        const y0 = Math.floor(y);
        const fx = x - x0;
        const fy = y - y0;
        for (let c = 0; c < 3; c += 1) {
          polar[(row * steps + k) * 3 + c] = (px(x0, y0, c) * (1 - fx) + px(x0 + 1, y0, c) * fx) * (1 - fy)
            + (px(x0, y0 + 1, c) * (1 - fx) + px(x0 + 1, y0 + 1, c) * fx) * fy;
        }
      }
    }
    return polar;
  }

  /**
   * Average each ring along its arc, over a number of samples that may change with the row and
   * the angle; uses running sums, wrapping round.
   *
   * @param {Float32Array} polar From ringsOf.
   * @param {number} rows
   * @param {Function} widthAt Called with (row, deg); the samples to average there.
   * @returns {Float32Array}
   */
  streakRings(polar, rows, widthAt) {
    const steps = this.samplesPerTurn;
    const out = new Float32Array(polar.length);
    const sums = new Float64Array(steps + 1);
    for (let row = 0; row < rows; row += 1) {
      for (let c = 0; c < 3; c += 1) {
        for (let k = 0; k < steps; k += 1) {
          sums[k + 1] = sums[k] + polar[(row * steps + k) * 3 + c];
        }
        const total = sums[steps];
        // The sum of samples from a to b (b not included), wrapping round any number of times.
        const sumTo = (n) => Math.floor(n / steps) * total + sums[((n % steps) + steps) % steps];
        for (let k = 0; k < steps; k += 1) {
          const width = widthAt(row, k * 360 / steps);
          const from = k - Math.floor(width / 2);
          out[(row * steps + k) * 3 + c] = (sumTo(from + width) - sumTo(from)) / width;
        }
      }
    }
    return out;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PlatterRim;
}
