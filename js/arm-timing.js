/**
 * ArmTiming: how long the tone arm takes for each of its moves, as one frozen value.
 *
 * The arm's motion and the turntable's sounds must agree on these: the turntable times the
 * needle-drop sound so its thump comes as the lowering needle lands, and waits for the arm to
 * finish cueing before it drops the needle. So the times are made once and the same value is
 * handed to both the arm (ToneArm) and the turntable (Turntable).
 *
 * Usable in the browser as a plain script (defines the global ArmTiming) and in Node for tests
 * (module.exports).
 */
class ArmTiming {
  /**
   * @param {object} times Seconds, each from 0 to 10.
   * @param {number} times.liftSeconds The cue lever raising the arm all the way.
   * @param {number} times.lowerSeconds The cue lever setting the needle down from all the way up.
   * @param {number} times.quickLowerSeconds The same, when the music is on already and the needle
   *   has to catch up with it.
   * @param {number} times.swingSeconds Swinging the raised arm between rest and record.
   * @param {number} times.hoverSeconds How long the raised arm hangs before it swings home.
   * @throws {TypeError} For a time that is missing or out of range: a bad timing is never made.
   */
  constructor({ liftSeconds, lowerSeconds, quickLowerSeconds, swingSeconds, hoverSeconds }) {
    const times = { liftSeconds, lowerSeconds, quickLowerSeconds, swingSeconds, hoverSeconds };
    for (const [name, value] of Object.entries(times)) {
      if (!Number.isFinite(value) || value < 0 || value > ArmTiming.MAX_SECONDS) {
        throw new TypeError(`ArmTiming: ${name} must be a number of seconds from 0 to ${ArmTiming.MAX_SECONDS}`);
      }
    }
    Object.assign(this, times);
    Object.freeze(this);
  }

  /** The longest any move may take. */
  static MAX_SECONDS = 10;

  /** @returns {number} Seconds to cue the arm from its rest: lift, then swing over the record. */
  cueSeconds() {
    return this.liftSeconds + this.swingSeconds;
  }

  /**
   * @returns {number} Seconds for the arm to clear the record on its way home: lift, hang, and
   *   swing over its rest (setting it down on the rest comes after).
   */
  clearSeconds() {
    return this.liftSeconds + this.hoverSeconds + this.swingSeconds;
  }
}

/** The timing for an arm given a bad one (each user warns): the settings' shipped times. */
ArmTiming.FALLBACK = new ArmTiming({
  liftSeconds: 0.4, lowerSeconds: 1, quickLowerSeconds: 0.15, swingSeconds: 1.2, hoverSeconds: 0.4,
});

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ArmTiming;
}
