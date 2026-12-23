/**
 * ValueCheck: the one shared check for values handed to a class.
 *
 * Every public constructor and method checks what it receives against its own spec, through
 * these functions, so the rule is the same everywhere: a bad value gets the agreed fallback and
 * a warning naming the setting (never the value, which may come from the listener's data), or,
 * with `strict`, a TypeError (for tests and dev tools).
 *
 * Usable in the browser as a plain script (defines the global ValueCheck) and in Node for tests
 * (module.exports). Other classes look it up as the global ValueCheck when called.
 */
class ValueCheck {
  /**
   * A whole number within a range.
   *
   * @param {*} value The value to check.
   * @param {object} spec
   * @param {string} spec.name What the value is, for the warning.
   * @param {number} spec.min Smallest allowed.
   * @param {number} spec.max Largest allowed.
   * @param {number} spec.fallback Used when the value is bad.
   * @param {boolean} [spec.strict=false] Raise instead of falling back.
   * @returns {number}
   */
  static wholeNumber(value, { name, min, max, fallback, strict = false }) {
    if (Number.isInteger(value) && value >= min && value <= max) {
      return value;
    }
    return ValueCheck.reject(`${name} must be a whole number from ${min} to ${max}`, fallback, strict);
  }

  /**
   * A number within a range (fractions allowed).
   *
   * @param {*} value
   * @param {{name: string, min: number, max: number, fallback: number, strict?: boolean}} spec
   * @returns {number}
   */
  static number(value, { name, min, max, fallback, strict = false }) {
    if (Number.isFinite(value) && value >= min && value <= max) {
      return value;
    }
    return ValueCheck.reject(`${name} must be a number from ${min} to ${max}`, fallback, strict);
  }

  /**
   * Text that is not empty.
   *
   * @param {*} value
   * @param {{name: string, fallback: string, strict?: boolean}} spec
   * @returns {string}
   */
  static text(value, { name, fallback, strict = false }) {
    if (typeof value === 'string' && value.trim() !== '') {
      return value;
    }
    return ValueCheck.reject(`${name} must be text`, fallback, strict);
  }

  /**
   * True or false.
   *
   * @param {*} value
   * @param {{name: string, fallback: boolean, strict?: boolean}} spec
   * @returns {boolean}
   */
  static boolean(value, { name, fallback, strict = false }) {
    if (typeof value === 'boolean') {
      return value;
    }
    return ValueCheck.reject(`${name} must be true or false`, fallback, strict);
  }

  /**
   * A function.
   *
   * @param {*} value
   * @param {{name: string, fallback: Function, strict?: boolean}} spec
   * @returns {Function}
   */
  static func(value, { name, fallback, strict = false }) {
    if (typeof value === 'function') {
      return value;
    }
    return ValueCheck.reject(`${name} must be a function`, fallback, strict);
  }

  /**
   * A hex color, '#' and six digits.
   *
   * @param {*} value
   * @param {{name: string, fallback: string, strict?: boolean}} spec
   * @returns {string}
   */
  static hexColor(value, { name, fallback, strict = false }) {
    if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) {
      return value;
    }
    return ValueCheck.reject(`${name} must be a color such as #535353`, fallback, strict);
  }

  /**
   * A list of whole numbers within a range, each larger than the one before.
   *
   * @param {*} value
   * @param {{name: string, min: number, max: number, maxCount: number, fallback: number[],
   *   strict?: boolean}} spec maxCount: the most numbers the list may hold (at least one).
   * @returns {number[]} A copy.
   */
  static risingWholeNumbers(value, { name, min, max, maxCount, fallback, strict = false }) {
    const good = Array.isArray(value) && value.length >= 1 && value.length <= maxCount
      && value.every((n, i) => Number.isInteger(n) && n >= min && n <= max && (i === 0 || n > value[i - 1]));
    if (good) {
      return value.slice();
    }
    return ValueCheck.reject(
      `${name} must be 1 to ${maxCount} rising whole numbers from ${min} to ${max}`, fallback.slice(), strict,
    );
  }

  /**
   * A list of a set number of numbers within a range, such as a point ([x, y]) or a span
   * ([from, to]); with `rising`, each larger than the one before.
   *
   * @param {*} value
   * @param {{name: string, min: number, max: number, count: number, rising?: boolean,
   *   fallback: number[], strict?: boolean}} spec count: how many numbers the list holds.
   * @returns {number[]} A copy.
   */
  static numbers(value, { name, min, max, count, rising = false, fallback, strict = false }) {
    const good = Array.isArray(value) && value.length === count
      && value.every((n, i) => Number.isFinite(n) && n >= min && n <= max && (!rising || i === 0 || n > value[i - 1]));
    if (good) {
      return value.slice();
    }
    const what = rising ? `${count} rising numbers` : `${count} numbers`;
    return ValueCheck.reject(`${name} must be ${what} from ${min} to ${max}`, fallback.slice(), strict);
  }

  /**
   * Report a bad value: raise when strict, otherwise warn and hand back the fallback.
   *
   * @param {string} message What was expected.
   * @param {*} fallback
   * @param {boolean} strict
   * @returns {*} The fallback.
   */
  static reject(message, fallback, strict) {
    if (strict) {
      throw new TypeError(message);
    }
    console.warn(`${message}; using the default.`);
    return fallback;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ValueCheck;
}
