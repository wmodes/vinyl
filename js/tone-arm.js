/**
 * ToneArm: where the tone arm points and how far it is raised.
 *
 * The arm swings about its hinge, from its rest (0°, as the picture has it) in over the record:
 * the first groove at the record's edge, the last near the label. The cue lever raises it and
 * lowers it, the lowering damped. Each order (cue, lift, lower, go home) replaces whatever the
 * arm was doing, starting from where it is; only lowering lets a swing under way finish first,
 * as the turntable times the lowering to the swing's end and the frames may run a little behind. With the needle down and the arm still, it tracks
 * the groove: across the record at the album's pace.
 *
 * The view moves it by each frame's time and draws the arm at the pose it gives back.
 *
 * Usable in the browser as a plain script (defines the global ToneArm) and in Node for tests
 * (module.exports). Needs the globals ArmTiming and ValueCheck.
 */
class ToneArm {
  /** The arm's rest, as the picture has it. */
  static REST_DEG = 0;

  /**
   * @param {object} options
   * @param {number} options.firstGrooveDeg The arm's angle over the first groove (album's start).
   * @param {number} options.lastGrooveDeg Over the last groove (album's end).
   * @param {ArmTiming} options.timing How long its moves take (shared with the turntable).
   * @param {boolean} [options.strict=false] Raise on bad values instead of warning.
   */
  constructor({ firstGrooveDeg, lastGrooveDeg, timing, strict = false }) {
    const angle = (value, name, fallback) => ValueCheck.number(value, { name: `ToneArm ${name}`, min: -180, max: 180, fallback, strict });
    this.firstGrooveDeg = angle(firstGrooveDeg, 'firstGrooveDeg', 20.4);
    this.lastGrooveDeg = angle(lastGrooveDeg, 'lastGrooveDeg', 43.2);
    this.timing = timing instanceof ArmTiming
      ? timing
      : ValueCheck.reject('ToneArm timing must be an ArmTiming', ArmTiming.FALLBACK, strict);
    this.strict = strict;
    this.angle = ToneArm.REST_DEG;
    this.raised = 0;       // 0: needle down (or arm on its rest); 1: all the way up
    this.moves = [];       // what the arm is doing, then will do: {kind, to} or {kind: 'wait', seconds}
    this.moveDone = 0;     // seconds into the first move
    this.moveFrom = null;  // where the first move started (angle or raise); null until it starts
    this.moveSeconds = 0;  // how long the first move takes, settled when it starts
  }

  /** Raise the arm and swing it over the first groove; it hangs there until lowered. */
  cue() {
    this.plan([{ kind: 'raise', to: 1 }, { kind: 'swing', to: this.firstGrooveDeg }]);
  }

  /** Raise the arm where it is (the cue lever up). */
  lift() {
    this.plan([{ kind: 'raise', to: 1 }]);
  }

  /**
   * Set the needle down where the arm is (the cue lever down). A swing under way finishes first,
   * so an arm cued over the first groove is set down on it, not a hair short of it (off the
   * record, where it would not track).
   *
   * @param {object} [options]
   * @param {boolean} [options.quickly=false] Drop it, to catch up with music already playing.
   */
  lower({ quickly = false } = {}) {
    const swing = this.moves.length > 0 && this.moves[0].kind === 'swing' ? this.moves[0] : null;
    if (swing) {
      this.moves = [swing, { kind: 'raise', to: 0, quickly }];   // the swing carries on from where it is
      return;
    }
    this.plan([{ kind: 'raise', to: 0, quickly }]);
  }

  /** Raise the arm, let it hang a moment, swing it home and set it on its rest. */
  goHome() {
    if (this.angle === ToneArm.REST_DEG) {
      this.plan([{ kind: 'raise', to: 0 }]);
      return;
    }
    this.plan([
      { kind: 'raise', to: 1 }, { kind: 'wait', seconds: this.timing.hoverSeconds },
      { kind: 'swing', to: ToneArm.REST_DEG }, { kind: 'raise', to: 0 },
    ]);
  }

  /**
   * The needle in the groove: put the arm where the album has got to, if the needle is down on
   * the record and the arm still. Otherwise nothing changes.
   *
   * @param {number} fraction How far through the album, from 0 (first groove) to 1 (last).
   * @returns {boolean} Whether the arm moved to it.
   */
  track(fraction) {
    if (!Number.isFinite(fraction)) {
      ValueCheck.reject('ToneArm track: fraction must be a number', null, this.strict);
      return false;
    }
    if (this.moves.length > 0 || this.raised > 0 || !this.isOverRecord()) {
      return false;
    }
    const f = Math.min(1, Math.max(0, fraction));
    this.angle = this.firstGrooveDeg + (this.lastGrooveDeg - this.firstGrooveDeg) * f;
    return true;
  }

  /** @returns {boolean} Whether the arm is doing something (or about to). */
  isMoving() {
    return this.moves.length > 0;
  }

  /**
   * Move on by a frame's time.
   *
   * @param {number} seconds Since the last frame; a bad value counts as none.
   * @returns {{angleDeg: number, raised: number}} The arm's pose: its angle, and how far it is
   *   raised, from 0 (down) to 1 (up).
   */
  move(seconds) {
    let left = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
    while (this.moves.length > 0) {
      const move = this.moves[0];
      if (this.moveFrom === null) {
        this.moveFrom = move.kind === 'swing' ? this.angle : this.raised;
        this.moveSeconds = this.secondsFor(move, this.moveFrom);
      }
      const step = Math.min(left, this.moveSeconds - this.moveDone);
      this.moveDone += step;
      left -= step;
      const t = this.moveSeconds === 0 ? 1 : this.moveDone / this.moveSeconds;
      if (move.kind === 'swing') {
        this.angle = this.moveFrom + (move.to - this.moveFrom) * ToneArm.easeInOut(t);
      } else if (move.kind === 'raise') {
        const eased = move.to > this.moveFrom ? ToneArm.easeInOut(t) : ToneArm.easeOut(t);
        this.raised = this.moveFrom + (move.to - this.moveFrom) * eased;
      }
      if (t < 1) {
        break;
      }
      this.moves.shift();
      this.moveDone = 0;
      this.moveFrom = null;
    }
    return { angleDeg: this.angle, raised: this.raised };
  }

  /**
   * Replace what the arm is doing with these moves, from where it is now.
   *
   * @param {object[]} moves
   */
  plan(moves) {
    this.moves = moves;
    this.moveDone = 0;
    this.moveFrom = null;
  }

  /**
   * How long a move takes from where it starts: the cue lever in proportion to how far it has to
   * go; a swing its full time, or none when the arm is already there.
   *
   * @param {object} move
   * @param {number} from The angle (a swing) or how far raised (the cue lever).
   * @returns {number} Seconds.
   */
  secondsFor(move, from) {
    if (move.kind === 'wait') {
      return move.seconds;
    }
    if (move.kind === 'swing') {
      return move.to === from ? 0 : this.timing.swingSeconds;
    }
    const { liftSeconds, lowerSeconds, quickLowerSeconds } = this.timing;
    const down = move.quickly ? quickLowerSeconds : lowerSeconds;
    return (move.to > from ? liftSeconds : down) * Math.abs(move.to - from);
  }

  /** @returns {boolean} Whether the arm is over the grooves. */
  isOverRecord() {
    const [low, high] = [this.firstGrooveDeg, this.lastGrooveDeg].sort((a, b) => a - b);
    return this.angle >= low && this.angle <= high;
  }

  /**
   * Slow, fast, slow: a hand's move.
   *
   * @param {number} t From 0 to 1.
   * @returns {number}
   */
  static easeInOut(t) {
    return t * t * (3 - 2 * t);
  }

  /**
   * Fast, then slowing: the damped cue lever setting the needle down.
   *
   * @param {number} t From 0 to 1.
   * @returns {number}
   */
  static easeOut(t) {
    return 1 - (1 - t) * (1 - t);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ToneArm;
}
