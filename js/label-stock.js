/**
 * LabelStock: the blank labels a record can be pressed with, and which one an album gets.
 *
 * Each label is a picture of a blank label, with its two inks: one for what is printed above
 * the label's middle band (the record company, the catalog number) and one for what is printed
 * below it (title, artist, songs, copyright). The two are the same on most labels; they differ
 * on one whose top half is a different color from its bottom half. Each also has its own way of
 * saying which side is up (SideMark). An album gets its label from
 * its hash (artist and title), so it is always pressed with the same one.
 *
 * Usable in the browser as a plain script (defines the global LabelStock) and in Node for tests
 * (module.exports). Needs the globals ValueCheck and SideMark.
 */
class LabelStock {
  /**
   * @param {object} options
   * @param {{image: string, topInk: string, bottomInk: string, sideNumbering: string,
   *   sideMark: object[]}[]} options.labels At least one; inks are colors such as #5d5242.
   * @param {boolean} [options.strict=false] Raise on a bad album instead of warning.
   * @throws {TypeError} For no labels, or a bad one: a bad stock is never made.
   */
  constructor({ labels, strict = false }) {
    if (!Array.isArray(labels) || labels.length === 0) {
      throw new TypeError('LabelStock: labels must be a list of at least one label');
    }
    this.labels = Object.freeze(labels.map((label, i) => {
      const name = `LabelStock label ${i + 1}`;
      if (!label || typeof label !== 'object') {
        throw new TypeError(`${name} must be an object`);
      }
      return Object.freeze({
        image: ValueCheck.text(label.image, { name: `${name} image`, strict: true }),
        topInk: ValueCheck.hexColor(label.topInk, { name: `${name} topInk`, strict: true }),
        bottomInk: ValueCheck.hexColor(label.bottomInk, { name: `${name} bottomInk`, strict: true }),
        sideMark: new SideMark({ numbering: label.sideNumbering, pieces: label.sideMark, name }),
      });
    }));
    this.strict = strict;
    Object.freeze(this);
  }

  /**
   * The label an album is pressed with.
   *
   * @param {LabelCopy} copy The album's label copy (its albumHash picks the label).
   * @returns {{image: string, topInk: string, bottomInk: string, sideMark: SideMark}} Frozen. For a bad copy, the
   *   first label, with a warning.
   */
  forCopy(copy) {
    const hash = copy && typeof copy.albumHash === 'function' ? copy.albumHash() : NaN;
    if (!Number.isInteger(hash) || hash < 0) {
      return ValueCheck.reject('LabelStock forCopy: not a label copy', this.labels[0], this.strict);
    }
    return this.labels[hash % this.labels.length];
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = LabelStock;
}
