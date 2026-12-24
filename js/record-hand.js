/**
 * RecordHand: the hand that takes a record off the platter and puts one on.
 *
 * Taking off: the hand raises the record from the platter, then carries it sideways out of
 * sight. Putting on: the record comes into sight already raised, is carried over the platter,
 * and is set down on it. Each order replaces whatever the hand was doing; the moves take the
 * time the order gives (from the handling sounds' cues), the raising and setting down at most
 * liftSeconds of it.
 *
 * The view moves it by each frame's time and draws the record at the place it gives back.
 *
 * Usable in the browser as a plain script (defines the global RecordHand) and in Node for tests
 * (module.exports). Needs the global ValueCheck.
 */
class RecordHand {
  /**
   * @param {object} options
   * @param {number} options.liftSeconds The hand raising the record off the platter, or setting
   *   it down on it. From 0 to 10.
   * @param {boolean} [options.strict=false] Raise on bad values instead of warning.
   */
  constructor({ liftSeconds, strict = false }) {
    this.liftSeconds = ValueCheck.number(liftSeconds, { name: 'RecordHand liftSeconds', min: 0, max: 10, fallback: 0.15, strict });
    this.strict = strict;
    this.x = 0;           // sideways from the platter, in pixels (negative: to the left)
    this.raised = 0;      // 0: on the platter; 1: held up
    this.moves = [];      // {kind: 'raise' | 'carry', to, seconds, ease}
    this.moveDone = 0;    // seconds into the first move
    this.moveFrom = null; // where the first move started; null until it starts
  }

  /**
   * Raise the record off the platter and carry it out of sight.
   *
   * @param {number} seconds From now until it is out of sight.
   * @param {number} awayPx Where out of sight is, sideways from the platter.
   */
  takeOff(seconds, awayPx) {
    const total = this.checkSeconds(seconds, 'takeOff');
    const lift = Math.min(this.liftSeconds, total / 2);
    this.plan([
      { kind: 'raise', to: 1, seconds: lift, ease: RecordHand.easeOut },
      { kind: 'carry', to: this.checkPx(awayPx, 'takeOff'), seconds: total - lift, ease: RecordHand.easeInOut },
    ]);
  }

  /**
   * Bring a record into sight, raised, carry it over the platter and set it down.
   *
   * @param {number} seconds From now until it is set down.
   * @param {number} fromPx Where it comes into sight from, sideways from the platter.
   */
  putOn(seconds, fromPx) {
    const total = this.checkSeconds(seconds, 'putOn');
    const lift = Math.min(this.liftSeconds, total / 2);
    this.x = this.checkPx(fromPx, 'putOn');
    this.raised = 1;
    this.plan([
      { kind: 'carry', to: 0, seconds: total - lift, ease: RecordHand.easeInOut },
      { kind: 'raise', to: 0, seconds: lift, ease: RecordHand.easeIn },
    ]);
  }

  /** @returns {boolean} Whether the hand is moving a record. */
  isMoving() {
    return this.moves.length > 0;
  }

  /**
   * Move on by a frame's time.
   *
   * @param {number} seconds Since the last frame; a bad value counts as none.
   * @returns {{xPx: number, raised: number}} The record's place: sideways from the platter, and
   *   how far it is held up, from 0 (on the platter) to 1.
   */
  move(seconds) {
    let left = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
    while (this.moves.length > 0) {
      const move = this.moves[0];
      const key = move.kind === 'carry' ? 'x' : 'raised';
      if (this.moveFrom === null) {
        this.moveFrom = this[key];
      }
      const step = Math.min(left, move.seconds - this.moveDone);
      this.moveDone += step;
      left -= step;
      const t = move.seconds === 0 ? 1 : this.moveDone / move.seconds;
      this[key] = this.moveFrom + (move.to - this.moveFrom) * move.ease(t);
      if (t < 1) {
        break;
      }
      this.moves.shift();
      this.moveDone = 0;
      this.moveFrom = null;
    }
    return { xPx: this.x, raised: this.raised };
  }

  /**
   * Replace what the hand is doing with these moves, from where the record is now.
   *
   * @param {object[]} moves
   */
  plan(moves) {
    this.moves = moves;
    this.moveDone = 0;
    this.moveFrom = null;
  }

  /**
   * An order's time, checked: a bad one is none, with a warning.
   *
   * @param {*} seconds
   * @param {string} order
   * @returns {number}
   */
  checkSeconds(seconds, order) {
    return ValueCheck.number(seconds, { name: `RecordHand ${order} seconds`, min: 0, max: 60, fallback: 0, strict: this.strict });
  }

  /**
   * An order's place, checked: a bad one is the platter, with a warning.
   *
   * @param {*} px
   * @param {string} order
   * @returns {number}
   */
  checkPx(px, order) {
    return ValueCheck.number(px, { name: `RecordHand ${order} place`, min: -100000, max: 100000, fallback: 0, strict: this.strict });
  }

  /** @param {number} t From 0 to 1. @returns {number} Slow, fast, slow: carrying. */
  static easeInOut(t) {
    return t * t * (3 - 2 * t);
  }

  /** @param {number} t From 0 to 1. @returns {number} Fast, then slowing: raising it off. */
  static easeOut(t) {
    return 1 - (1 - t) * (1 - t);
  }

  /** @param {number} t From 0 to 1. @returns {number} Slow, then faster: setting it down. */
  static easeIn(t) {
    return t * t;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = RecordHand;
}
