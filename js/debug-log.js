/**
 * DebugLog: a panel on the right edge of the page that lists what the player does, with the
 * time of each line. For finding problems while testing; the listener never sees it unless the
 * page address asks for it (see isWanted).
 *
 * Besides the lines it is given, it can copy the page's console warnings and errors (so the
 * classes' own warnings show without opening the browser's console), and the page's uncaught
 * errors and failed promises.
 *
 * Usable in the browser as a plain script (defines the global DebugLog) and in Node for tests of
 * isWanted() and timeOf() (module.exports). Needs the global DomBuilder in the browser.
 */
class DebugLog {
  /**
   * @param {object} options
   * @param {HTMLElement} options.container Where the panel goes (the page's body).
   * @param {number} options.maxLines How many lines it keeps; older lines drop off the top.
   * @param {Function} [options.now] Returns the current Date, injectable for tests.
   */
  constructor({ container, maxLines, now = () => new Date() }) {
    this.maxLines = maxLines;
    this.now = now;
    this.build(container);
  }

  /**
   * Whether a page address asks for the debug log.
   *
   * @param {string} search The address's query, as in location.search.
   * @param {string} parameter The parameter that turns the log on.
   * @returns {boolean}
   */
  static isWanted(search, parameter) {
    return new URLSearchParams(search).has(parameter);
  }

  /**
   * Make the panel: a title bar with a button that folds the panel away, and the lines.
   *
   * @param {HTMLElement} container
   */
  build(container) {
    this.panel = DomBuilder.element('div', 'debug-log');
    const title = DomBuilder.element('div', 'debug-log-title', 'Debug log');
    this.toggle = DomBuilder.element('button', 'debug-log-toggle', '–');
    this.toggle.type = 'button';
    this.toggle.title = 'Fold the debug log away';
    this.toggle.addEventListener('click', () => this.fold());
    title.append(this.toggle);
    this.lines = DomBuilder.element('div', 'debug-log-lines');
    this.panel.append(title, this.lines);
    container.append(this.panel);
  }

  /** Fold the panel down to its title bar, or open it again. */
  fold() {
    const folded = this.panel.classList.toggle('folded');
    this.toggle.textContent = folded ? '+' : '–';
    this.toggle.title = folded ? 'Open the debug log' : 'Fold the debug log away';
  }

  /**
   * Add a line.
   *
   * @param {string} text
   * @param {string} [kind='info'] 'info', 'warn' or 'error'; sets the line's color.
   */
  add(text, kind = 'info') {
    const line = DomBuilder.element('div', `debug-log-line ${kind}`, `${DebugLog.timeOf(this.now())} ${text}`);
    const atBottom = this.lines.scrollTop + this.lines.clientHeight >= this.lines.scrollHeight - 4;
    this.lines.append(line);
    while (this.lines.childElementCount > this.maxLines) {
      this.lines.firstElementChild.remove();
    }
    if (atBottom) {
      this.lines.scrollTop = this.lines.scrollHeight;
    }
  }

  /**
   * Copy the console's warnings and errors into the log. They still go to the console as well.
   *
   * @param {Console} target The console to copy from.
   */
  copyConsole(target) {
    for (const kind of ['warn', 'error']) {
      const original = target[kind].bind(target);
      target[kind] = (...args) => {
        original(...args);
        this.add(args.map((arg) => DebugLog.textOf(arg)).join(' '), kind);
      };
    }
  }

  /**
   * Log the page's uncaught errors and failed promises.
   *
   * @param {Window} win
   */
  catchPageErrors(win) {
    win.addEventListener('error', (event) => {
      this.add(`Uncaught error: ${DebugLog.textOf(event.error || event.message)}`, 'error');
    });
    win.addEventListener('unhandledrejection', (event) => {
      this.add(`Failed promise: ${DebugLog.textOf(event.reason)}`, 'error');
    });
  }

  /**
   * A value as log text: errors with their stack's first frame, objects as JSON.
   *
   * @param {*} value
   * @returns {string}
   */
  static textOf(value) {
    if (value instanceof Error) {
      const frame = (value.stack || '').split('\n').find((l) => l.includes('.js')) || '';
      return `${value.name}: ${value.message} ${frame.trim()}`;
    }
    if (typeof value === 'object' && value !== null) {
      try {
        return JSON.stringify(value);
      } catch (err) {
        return String(value);
      }
    }
    return String(value);
  }

  /**
   * A time as hh:mm:ss.mmm.
   *
   * @param {Date} date
   * @returns {string}
   */
  static timeOf(date) {
    const two = (n) => String(n).padStart(2, '0');
    return `${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}.${String(date.getMilliseconds()).padStart(3, '0')}`;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = DebugLog;
}
