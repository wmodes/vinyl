/**
 * SignInPanel: the player's sign-in box, shown on the home page to listeners who are not signed
 * in, in the player's own frame. Showing it marks the page as signed out (the class signed-out
 * on the page), and the stylesheet hides what needs a sign-in: search, the panel and control
 * buttons, the recents, the shelf and the control bar.
 *
 * A browser view: defines the global SignInPanel; usable in Node for tests (module.exports).
 */
class SignInPanel {
  /**
   * @param {object} options
   * @param {HTMLElement} options.page The element marked signed-out (the page's body).
   * @param {HTMLElement} options.box The sign-in box.
   * @param {HTMLElement} options.title The box's title.
   * @param {HTMLElement} options.text The box's message.
   * @param {HTMLElement} options.button The "Log in with Spotify" button.
   * @param {{title: string, text: string, button: string}} options.words What the box says.
   * @param {Function} options.onSignIn Called when the button is pressed (starts Spotify's sign-in).
   */
  constructor({ page, box, title, text, button, words, onSignIn }) {
    this.page = page;
    this.box = box;
    title.textContent = words.title;
    text.textContent = words.text;
    button.textContent = words.button;
    button.addEventListener('click', () => onSignIn());
  }

  /** Show the sign-in box, and mark the page as signed out. */
  show() {
    this.page.classList.toggle('signed-out', true);
    this.box.style.display = '';
  }

  /** @returns {boolean} Whether the sign-in box is showing. */
  isShowing() {
    return this.page.classList.contains('signed-out');
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SignInPanel;
}
