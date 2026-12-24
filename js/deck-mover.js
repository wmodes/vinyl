/**
 * DeckMover: puts the turntable's deck where it can be seen: in its spot on the home page,
 * beside the "On the turntable" card, while Home shows, and in the Turntable panel while that
 * shows. Other panels leave it where it is (out of sight with its panel).
 *
 * There is one deck, moved, not a copy: the record, the arm and the platter carry on as they
 * were, and the deck fits itself to its new place. Clicking the deck in its home spot asks for
 * the Turntable panel (onSpotPicked). The move is not animated here; the page animates the
 * change of panel (PanelSwitcher's transition, and the deck's view transition in the stylesheet).
 *
 * A browser view: defines the global DeckMover; usable in Node for tests (module.exports).
 */
class DeckMover {
  /**
   * @param {object} options
   * @param {HTMLElement} options.deck The deck (the Turntable view's container).
   * @param {HTMLElement} options.homeSpot Its place on the home page.
   * @param {HTMLElement} options.turntablePanel Its place in the Turntable panel.
   * @param {Function} options.onSpotPicked Called when the deck is clicked in its home spot.
   */
  constructor({ deck, homeSpot, turntablePanel, onSpotPicked }) {
    this.deck = deck;
    this.places = { home: homeSpot, turntable: turntablePanel };
    homeSpot.addEventListener('click', () => onSpotPicked());
  }

  /**
   * A panel is showing: put the deck in it, if it is one the deck belongs in.
   *
   * @param {string} panelName The panel's name, as PanelSwitcher gives it.
   */
  show(panelName) {
    const place = Object.hasOwn(this.places, panelName) ? this.places[panelName] : null;
    if (place && this.deck.parentNode !== place) {
      place.appendChild(this.deck);
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = DeckMover;
}
