/**
 * SideMark: how one blank label says which side of the record is up, as one frozen value.
 *
 * A side mark is one or more pieces of print, each with its own place, size and typeface, such
 * as a thin "Side" and a big bold number. {side} in a piece's text is where the side goes,
 * counted the label's own way: 1 2 3, A B C, I II III or One Two Three. A label may have no
 * mark at all (no pieces).
 *
 * Usable in the browser as a plain script (defines the global SideMark) and in Node for tests
 * (module.exports). Needs the global ValueCheck.
 */
class SideMark {
  /** What stands for the side in a piece's text. */
  static SIDE = '{side}';

  /** The most sides a record can have: as many as there are letters. */
  static MOST_SIDES = 26;

  static WORDS = Object.freeze(['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']);

  /** The ways of counting, each named by how it writes side one. */
  static NUMBERINGS = Object.freeze({
    1: (side) => String(side),
    A: (side) => String.fromCharCode(64 + side),
    I: (side) => 'X'.repeat(Math.floor(side / 10))
      + ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'][side % 10],
    One: (side) => SideMark.WORDS[side - 1] || String(side),
  });

  /**
   * @param {object} options
   * @param {string} options.numbering '1', 'A', 'I' or 'One': how this label writes side one.
   * @param {object[]} options.pieces Each {text, atPx, sizePx, weight, font, ink, italic?,
   *   align?} (see turntableLabels in js/config.js).
   * @param {string} [options.name='SideMark'] What the mark is called in an error.
   * @throws {TypeError} For a bad numbering or piece: a bad mark is never made.
   */
  constructor({ numbering, pieces, name = 'SideMark' }) {
    if (!Object.hasOwn(SideMark.NUMBERINGS, String(numbering))) {
      throw new TypeError(`${name} sideNumbering must be one of ${Object.keys(SideMark.NUMBERINGS).join(', ')}`);
    }
    if (!Array.isArray(pieces)) {
      throw new TypeError(`${name} sideMark must be a list`);
    }
    this.numbering = String(numbering);
    this.pieces = Object.freeze(pieces.map((piece, i) => SideMark.checkPiece(piece, `${name} sideMark[${i}]`)));
    Object.freeze(this);
  }

  /**
   * Check one piece of print.
   *
   * @param {*} piece
   * @param {string} name What it is called in an error.
   * @returns {Readonly<object>} A frozen copy, with italic and align filled in.
   * @throws {TypeError} For a bad piece.
   */
  static checkPiece(piece, name) {
    const raw = piece && typeof piece === 'object' ? piece : {};
    const spec = (key, more = {}) => ({ name: `${name}.${key}`, strict: true, ...more });
    const align = raw.align === undefined ? 'middle' : raw.align;
    if (align !== 'left' && align !== 'middle') {
      throw new TypeError(`${name}.align must be left or middle`);
    }
    return Object.freeze({
      text: ValueCheck.text(raw.text, spec('text')),
      atPx: Object.freeze(ValueCheck.numbers(raw.atPx, spec('atPx', { min: -552, max: 552, count: 2, fallback: [] }))),
      sizePx: ValueCheck.number(raw.sizePx, spec('sizePx', { min: 1, max: 200 })),
      weight: ValueCheck.wholeNumber(raw.weight, spec('weight', { min: 100, max: 900 })),
      font: ValueCheck.text(raw.font, spec('font')),
      ink: ValueCheck.hexColor(raw.ink, spec('ink')),
      italic: raw.italic === undefined ? false : ValueCheck.boolean(raw.italic, spec('italic')),
      align,
    });
  }

  /**
   * The pieces to print for a side, with the side written in.
   *
   * @param {number} side 1 for the first side.
   * @returns {object[]} Copies. A bad side counts as the first, with a warning.
   */
  printed(side) {
    const checked = ValueCheck.wholeNumber(side, {
      name: 'SideMark side', min: 1, max: SideMark.MOST_SIDES, fallback: 1,
    });
    const written = SideMark.NUMBERINGS[this.numbering](checked);
    return this.pieces.map((piece) => ({ ...piece, text: piece.text.replaceAll(SideMark.SIDE, written) }));
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SideMark;
}
