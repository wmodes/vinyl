/**
 * SearchBox: the album search field. Pressing Enter searches; the results go to a listener.
 *
 * A browser view: defines the global SearchBox.
 */
class SearchBox {
  /**
   * @param {object} options
   * @param {HTMLInputElement} options.input The search field.
   * @param {Function} options.search Takes the query; returns a promise of Album[].
   * @param {Function} options.onResults Called with the albums found and the words searched for.
   * @param {Function} [options.onFocusChange] Called with true when the field gains focus and
   *   false when it loses it.
   */
  constructor({ input, search, onResults, onFocusChange = () => {} }) {
    this.input = input;
    this.search = search;
    this.onResults = onResults;
    this.input.addEventListener('keyup', (event) => {
      if (event.key === 'Enter') {
        this.submit();
      }
    });
    this.input.addEventListener('focus', () => onFocusChange(true));
    this.input.addEventListener('blur', () => onFocusChange(false));
  }

  /**
   * Search for what is in the field and pass on the results.
   *
   * @returns {Promise<void>}
   */
  async submit() {
    const query = this.input.value.trim();
    if (query === '') {
      return;
    }
    this.onResults(await this.search(query), query);
  }

  /** Put the cursor in the field. */
  focus() {
    this.input.focus();
  }

  /** Take the cursor out of the field. */
  blur() {
    this.input.blur();
  }
}
