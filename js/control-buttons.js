/**
 * ControlButtons: the side panel's search and crackle buttons.
 *
 * The search button puts the cursor in the search field (or takes it out) and lights while the
 * field has it. The crackle button turns the crackle on and off and lights while it is on.
 *
 * A browser view: defines the global ControlButtons.
 */
class ControlButtons {
  /**
   * @param {object} options
   * @param {HTMLElement} options.searchButton
   * @param {HTMLElement} options.crackleButton
   * @param {SearchBox} options.searchBox
   * @param {SoundEffects} options.sounds Holds the crackle switch.
   */
  constructor({ searchButton, crackleButton, searchBox, sounds }) {
    this.searchButton = searchButton;
    this.crackleButton = crackleButton;
    this.searchBox = searchBox;
    this.sounds = sounds;
    this.searchButton.addEventListener('click', () => this.toggleSearch());
    this.crackleButton.addEventListener('click', () => this.toggleCrackle());
    this.showCrackle();
  }

  /** Put the cursor in the search field, or take it out if it is there. */
  toggleSearch() {
    if (this.searchButton.classList.contains('active')) {
      this.searchBox.blur();
    } else {
      this.searchBox.focus();
    }
  }

  /**
   * Light the search button while the search field has the cursor.
   *
   * @param {boolean} searching
   */
  showSearching(searching) {
    this.searchButton.classList.toggle('active', searching);
  }

  /** Turn the crackle on or off. */
  toggleCrackle() {
    this.sounds.setCrackleEnabled(!this.sounds.isCrackleEnabled());
    this.showCrackle();
  }

  /** Light the crackle button while the crackle is on. */
  showCrackle() {
    this.crackleButton.classList.toggle('active', this.sounds.isCrackleEnabled());
  }
}
