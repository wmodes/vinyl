/** UseLimiter: lets each user do something a set number of times in each stretch of time. */
export class UseLimiter {
  /**
   * @param {object} options
   * @param {number} options.count How many uses each stretch allows.
   * @param {number} options.everySeconds How long a stretch is.
   * @param {Function} [options.now] Milliseconds now, injectable for tests.
   */
  constructor({ count, everySeconds, now = Date.now }) {
    this.count = count;
    this.everyMs = everySeconds * 1000;
    this.now = now;
    this.startedAt = now();
    this.uses = new Map();
  }

  /**
   * Count one use.
   *
   * @param {string} user Who is using it.
   * @returns {boolean} False when they have had their share.
   */
  allow(user) {
    if (this.now() - this.startedAt >= this.everyMs) {
      this.startedAt = this.now();
      this.uses.clear();
    }
    const used = this.uses.get(user) ?? 0;
    if (used >= this.count) {
      return false;
    }
    this.uses.set(user, used + 1);
    return true;
  }
}
