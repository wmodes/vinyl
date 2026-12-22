/**
 * HomePanel: the home page: a greeting for the time of day, and "Jump back in" (the
 * throwbacks), or a welcome for new listeners who have none yet.
 *
 * Usable in the browser as a plain script (defines the global HomePanel) and in Node for tests
 * of greetingFor() (module.exports).
 */
class HomePanel {
  /**
   * @param {object} options
   * @param {HTMLElement} options.greeting Where the greeting goes.
   * @param {HTMLElement} options.throwbacks The "Jump back in" section.
   * @param {HTMLElement} options.welcome The welcome for new listeners.
   * @param {AlbumGrid} options.throwbackGrid Shows the throwbacks.
   * @param {ReadonlyArray<{beforeHour: number, text: string}>} options.greetings From the settings.
   * @param {Function} [options.now] Returns the current Date, injectable for tests.
   */
  constructor({ greeting, throwbacks, welcome, throwbackGrid, greetings, now = () => new Date() }) {
    this.greeting = greeting;
    this.throwbacks = throwbacks;
    this.welcome = welcome;
    this.throwbackGrid = throwbackGrid;
    this.greetings = greetings;
    this.now = now;
  }

  /**
   * Show the greeting and the throwbacks (or the welcome, when there are none).
   *
   * @param {Album[]} throwbacks
   */
  show(throwbacks) {
    this.greeting.textContent = HomePanel.greetingFor(this.now().getHours(), this.greetings);
    this.throwbackGrid.show(throwbacks);
    const hasThrowbacks = throwbacks.length > 0;
    this.throwbacks.style.display = hasThrowbacks ? '' : 'none';
    this.welcome.style.display = hasThrowbacks ? 'none' : '';
  }

  /**
   * The greeting for an hour: the first whose beforeHour the hour has not reached; the last
   * one if the hour is past them all.
   *
   * @param {number} hour From 0 to 23.
   * @param {ReadonlyArray<{beforeHour: number, text: string}>} greetings
   * @returns {string}
   */
  static greetingFor(hour, greetings) {
    if (!Array.isArray(greetings) || greetings.length === 0) {
      return '';
    }
    const match = greetings.find((g) => hour < g.beforeHour);
    return (match || greetings[greetings.length - 1]).text;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = HomePanel;
}
