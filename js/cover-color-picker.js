/**
 * CoverColorPicker: picks the color an album's cover is shown against, Spotify-style: the cover's
 * main color, kept within a range of lightness so white text on it always reads. A cover with
 * no real color (black, white, grey) gets the plain color instead.
 *
 * Reading the cover's pixels is handed in (readColor, ColorThief in the browser), so this class
 * only holds the rule.
 *
 * Usable in the browser as a plain script (defines the global CoverColorPicker) and in Node for
 * tests (module.exports). Needs the global ValueCheck.
 */
class CoverColorPicker {
  /**
   * @param {object} options
   * @param {Function} options.readColor Takes a loaded image; returns its main color as
   *   {h: 0–360, s: 0–100, l: 0–100}.
   * @param {number} options.lightnessMinPercent The darkest a cover's color is shown.
   * @param {number} options.lightnessMaxPercent The lightest a cover's color is shown.
   * @param {number} options.saturationMinPercent Covers less colorful than this get the plain color.
   * @param {string} options.plainColor For covers with no real color, and when a cover cannot be
   *   read: a hex color such as '#535353'.
   * @param {boolean} [options.strict=false] Raise instead of warning (for tests and dev tools).
   */
  constructor({ readColor, lightnessMinPercent, lightnessMaxPercent, saturationMinPercent, plainColor, strict = false }) {
    this.strict = strict;
    this.readColor = ValueCheck.func(readColor, {
      name: 'CoverColorPicker readColor', fallback: () => null, strict,
    });
    const percent = (value, name, fallback) => ValueCheck.wholeNumber(value, {
      name: `CoverColorPicker ${name}`, min: 0, max: 100, fallback, strict,
    });
    this.lightnessMin = percent(lightnessMinPercent, 'lightnessMinPercent', 20);
    this.lightnessMax = percent(lightnessMaxPercent, 'lightnessMaxPercent', 60);
    if (this.lightnessMin > this.lightnessMax) {
      ValueCheck.reject('CoverColorPicker lightnessMinPercent must not be above lightnessMaxPercent', null, strict);
      this.lightnessMin = 20;
      this.lightnessMax = 60;
    }
    this.saturationMin = percent(saturationMinPercent, 'saturationMinPercent', 15);
    this.plainColor = ValueCheck.hexColor(plainColor, {
      name: 'CoverColorPicker plainColor', fallback: '#535353', strict,
    });
  }

  /**
   * The color to show a cover against.
   *
   * @param {HTMLImageElement} image The cover, loaded.
   * @returns {string} A CSS color.
   */
  colorOf(image) {
    let color;
    try {
      color = this.readColor(image);
    } catch (err) {
      if (this.strict) {
        throw err;
      }
      console.warn('CoverColorPicker: could not read the cover; using the plain color.');
      return this.plainColor;
    }
    if (!CoverColorPicker.isHsl(color)) {
      return ValueCheck.reject('CoverColorPicker: the cover gave no color', this.plainColor, this.strict);
    }
    if (color.s < this.saturationMin) {
      return this.plainColor;
    }
    const lightness = Math.min(Math.max(color.l, this.lightnessMin), this.lightnessMax);
    return `hsl(${color.h} ${color.s}% ${lightness}%)`;
  }

  /**
   * @param {*} color
   * @returns {boolean} Whether it is {h, s, l}, each a number in its range.
   */
  static isHsl(color) {
    const within = (value, max) => Number.isFinite(value) && value >= 0 && value <= max;
    return Boolean(color) && within(color.h, 360) && within(color.s, 100) && within(color.l, 100);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = CoverColorPicker;
}
