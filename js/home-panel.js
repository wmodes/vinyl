/**
 * HomePanel: the home page, a shelf: a greeting for the time of day; the album on the turntable
 * (or, before one plays, the last one played); "Jump back in" (most-played albums no longer in
 * the recents); and "Other albums" (by the artists played lately). New listeners, with nothing
 * played yet, see a welcome instead; they can close it, and it stays closed on later visits
 * (remembered in the storage it is handed).
 *
 * The rows come from elsewhere (RecordKeeper, OtherAlbumsFinder); this class only shows them.
 *
 * Usable in the browser as a plain script (defines the global HomePanel) and in Node for tests
 * (module.exports).
 */
class HomePanel {
  /** Storage key that remembers the welcome was closed. */
  static WELCOME_CLOSED_KEY = 'welcomeClosed';

  /**
   * @param {object} options
   * @param {HTMLElement} options.greeting Where the greeting goes.
   * @param {HTMLElement} options.greetingBox The greeting's whole box, which fades and closes up.
   * @param {object} options.turntableCard The album-on-the-turntable card's parts: section,
   *   label, card, cover (an img), name, artist, year.
   * @param {HTMLElement} options.jumpBackIn The "Jump back in" section.
   * @param {AlbumGrid} options.jumpBackInGrid Shows "Jump back in".
   * @param {HTMLElement} options.otherAlbums The "Other albums" section.
   * @param {AlbumGrid} options.otherAlbumsGrid Shows "Other albums".
   * @param {HTMLElement} options.welcome The welcome for new listeners.
   * @param {HTMLElement} options.welcomeCloser The welcome's close button.
   * @param {Storage} options.storage Remembers that the welcome was closed (localStorage).
   * @param {ReadonlyArray<{beforeHour: number, text: string}>} options.greetings From the settings.
   * @param {{onTheTurntable: string, lastOnTheTurntable: string}} options.labels The card's labels.
   * @param {Function} options.onPick Called with the card's album when it is clicked to play it.
   * @param {Function} [options.now] Returns the current Date, injectable for tests.
   * @param {Function} [options.setTimer] setTimeout, injectable for tests.
   */
  constructor({
    greeting, greetingBox, turntableCard, jumpBackIn, jumpBackInGrid, otherAlbums, otherAlbumsGrid,
    welcome, welcomeCloser, storage, greetings, labels, onPick, now = () => new Date(),
    setTimer = (fn, ms) => setTimeout(fn, ms),
  }) {
    this.greeting = greeting;
    this.greetingBox = greetingBox;
    this.setTimer = setTimer;
    this.turntableCard = turntableCard;
    this.jumpBackIn = jumpBackIn;
    this.jumpBackInGrid = jumpBackInGrid;
    this.otherAlbums = otherAlbums;
    this.otherAlbumsGrid = otherAlbumsGrid;
    this.welcome = welcome;
    this.storage = storage;
    this.greetings = greetings;
    this.labels = labels;
    this.now = now;
    this.cardAlbum = null;
    this.cardPlayable = false;
    this.welcomeClosed = this.readWelcomeClosed();
    welcomeCloser.addEventListener('click', () => this.closeWelcome());
    turntableCard.card.addEventListener('click', () => {
      if (this.cardPlayable) {
        onPick(this.cardAlbum);
      }
    });
  }

  /**
   * Show the shelf.
   *
   * @param {object} shelf
   * @param {Album|null} shelf.album The album on the turntable, or the last one played; null
   *   for none.
   * @param {boolean} shelf.onTurntable Whether that album is on the turntable now (otherwise the
   *   card offers to play it).
   * @param {Album[]} shelf.jumpBackIn
   * @param {boolean} shelf.hasHistory Whether the listener has played anything (otherwise the
   *   welcome shows, unless closed).
   */
  show({ album, onTurntable, jumpBackIn, hasHistory }) {
    this.greeting.textContent = HomePanel.greetingFor(this.now().getHours(), this.greetings);
    this.showCard(album, onTurntable);
    this.jumpBackInGrid.show(jumpBackIn);
    HomePanel.reveal(this.jumpBackIn, jumpBackIn.length > 0);
    HomePanel.reveal(this.welcome, !hasHistory && !this.welcomeClosed);
  }

  /**
   * Show the "Other albums" row (it arrives later than the rest: Spotify is asked for it).
   *
   * @param {Album[]} albums
   */
  showOtherAlbums(albums) {
    this.otherAlbumsGrid.show(albums);
    HomePanel.reveal(this.otherAlbums, albums.length > 0);
  }

  /**
   * Fill in the album-on-the-turntable card.
   *
   * @param {Album|null} album
   * @param {boolean} onTurntable
   */
  showCard(album, onTurntable) {
    const parts = this.turntableCard;
    this.cardAlbum = album;
    this.cardPlayable = Boolean(album) && !onTurntable;
    HomePanel.reveal(parts.section, Boolean(album));
    if (!album) {
      return;
    }
    parts.label.textContent = onTurntable ? this.labels.onTheTurntable : this.labels.lastOnTheTurntable;
    parts.cover.src = album.imageUrl;
    parts.cover.alt = `${album.name} album art`;
    parts.name.textContent = album.name;
    parts.artist.textContent = album.artist;
    parts.year.textContent = album.year;
    parts.card.classList.toggle('playable', this.cardPlayable);
    parts.card.title = this.cardPlayable ? `Play ${album.name}` : '';
  }

  /** Close the welcome, and remember that for later visits. */
  closeWelcome() {
    this.welcomeClosed = true;
    HomePanel.reveal(this.welcome, false);
    try {
      this.storage.setItem(HomePanel.WELCOME_CLOSED_KEY, 'true');
    } catch (err) {
      console.warn('HomePanel: could not remember that the welcome was closed.');
    }
  }

  /** @returns {boolean} Whether the listener closed the welcome on an earlier visit. */
  readWelcomeClosed() {
    try {
      return this.storage.getItem(HomePanel.WELCOME_CLOSED_KEY) === 'true';
    } catch (err) {
      console.warn('HomePanel: could not read whether the welcome was closed; showing it.');
      return false;
    }
  }

  /**
   * Show or hide an element.
   *
   * @param {HTMLElement} element
   * @param {boolean} visible
   */
  static reveal(element, visible) {
    element.style.display = visible ? '' : 'none';
  }

  /**
   * Fade the greeting away after a while, then close up its space (the page's stylesheet times
   * both, on the class greeting-gone).
   *
   * @param {number} delayMs How long it stays, in milliseconds.
   */
  fadeGreetingAfter(delayMs) {
    const delay = ValueCheck.wholeNumber(delayMs, {
      name: 'HomePanel greeting fade delay', min: 0, max: 24 * 60 * 60 * 1000, fallback: 5 * 60 * 1000,
    });
    this.setTimer(() => {
      // Height can only animate between two numbers, so fix the box at its height first.
      this.greetingBox.style.height = `${this.greetingBox.scrollHeight}px`;
      this.greetingBox.getBoundingClientRect();   // lay out at that height before it changes
      this.greetingBox.classList.toggle('greeting-gone', true);
    }, delay);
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
