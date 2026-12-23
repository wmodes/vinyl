/**
 * PlatterMotor: the platter's speed and angle.
 *
 * Switched on, the platter speeds up at a steady rate to full speed; switched off, it slows at
 * a steady rate to a stop, like a direct-drive motor and then friction. The view asks it to turn
 * by each frame's time and draws the record at the angle it gives back.
 *
 * Usable in the browser as a plain script (defines the global PlatterMotor) and in Node for
 * tests (module.exports). Needs the global ValueCheck.
 */
class PlatterMotor {
  /**
   * @param {object} options
   * @param {number} options.rpm Full speed, in turns a minute.
   * @param {number} options.spinUpSeconds From a stop to full speed.
   * @param {number} options.spinDownSeconds From full speed to a stop.
   * @param {boolean} [options.strict=false] Raise on bad values instead of warning.
   */
  constructor({ rpm, spinUpSeconds, spinDownSeconds, strict = false }) {
    const turnsPerMinute = ValueCheck.number(rpm, { name: 'PlatterMotor rpm', min: 1, max: 100, fallback: 33.33, strict });
    this.fullSpeed = turnsPerMinute * 360 / 60;   // degrees a second
    this.spinUpSeconds = ValueCheck.number(spinUpSeconds, {
      name: 'PlatterMotor spinUpSeconds', min: 0, max: 10, fallback: 0.5, strict,
    });
    this.spinDownSeconds = ValueCheck.number(spinDownSeconds, {
      name: 'PlatterMotor spinDownSeconds', min: 0, max: 10, fallback: 1, strict,
    });
    this.on = false;
    this.speed = 0;      // degrees a second
    this.angle = 0;      // degrees, from 0 to 360
  }

  /** Start the motor. */
  switchOn() {
    this.on = true;
  }

  /** Stop the motor; the platter coasts to a stop. */
  switchOff() {
    this.on = false;
  }

  /** @returns {boolean} Whether the motor is on. */
  isOn() {
    return this.on;
  }

  /** @returns {boolean} Whether the platter is turning (it may be coasting with the motor off). */
  isTurning() {
    return this.speed > 0;
  }

  /** @returns {number} How fast the platter turns, from 0 (stopped) to 1 (full speed). */
  speedFraction() {
    return this.speed / this.fullSpeed;
  }

  /**
   * @returns {number} How far the platter would still turn, in degrees, if the motor stopped
   *   now: it slows steadily, so speed squared over twice the slowing.
   */
  stoppingDistanceDeg() {
    if (this.spinDownSeconds === 0) {
      return 0;
    }
    const slowing = this.fullSpeed / this.spinDownSeconds;
    return this.speed * this.speed / (2 * slowing);
  }

  /**
   * Let time pass: the speed moves toward full or toward a stop, and the platter turns.
   *
   * @param {number} seconds Time since the last turn; a bad value turns it not at all.
   * @returns {number} The platter's angle, in degrees from 0 to 360.
   */
  turn(seconds) {
    const dt = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
    if (dt === 0) {
      return this.angle;
    }
    const target = this.on ? this.fullSpeed : 0;
    const rampSeconds = this.on ? this.spinUpSeconds : this.spinDownSeconds;
    const before = this.speed;
    // While ramping, the platter turns at the average of the speeds at either end of the ramp;
    // once at the target speed (maybe partway through this step), at that speed. With no ramp
    // the speed is the target's at once.
    const rate = rampSeconds === 0 ? Infinity : this.fullSpeed / rampSeconds;
    const rampTime = Math.min(dt, Math.abs(target - before) / rate);
    const reached = rampTime < dt ? target : before + Math.sign(target - before) * rate * rampTime;
    const turned = (before + reached) / 2 * rampTime + reached * (dt - rampTime);
    this.speed = reached;
    this.angle = (this.angle + turned) % 360;
    return this.angle;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PlatterMotor;
}
