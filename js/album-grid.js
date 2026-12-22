/**
 * AlbumGrid: shows albums as cover cards in a grid; clicking a card picks that album.
 *
 * Used for search results and for "Jump back in". The cards are built with DOM calls, so an
 * album's name is always shown as text, never read as markup.
 *
 * A browser view: defines the global AlbumGrid. Needs the global DomBuilder.
 */
class AlbumGrid {
  /** The play symbol on each card. */
  static PLAY_ICON = 'M7.05 3.606l13.49 7.788a.7.7 0 010 1.212L7.05 20.394A.7.7 0 016 19.788V4.212a.7.7 0 011.05-.606z';

  /**
   * @param {object} options
   * @param {HTMLElement} options.container Where the cards go.
   * @param {Function} options.onPick Called with the Album clicked.
   * @param {boolean} [options.showYear=true] Whether cards show the release year.
   */
  constructor({ container, onPick, showYear = true }) {
    this.container = container;
    this.onPick = onPick;
    this.showYear = showYear;
    this.albums = [];
    // One listener for all cards, attached once.
    this.container.addEventListener('click', (event) => {
      const card = event.target.closest('.album');
      if (card && this.container.contains(card)) {
        this.onPick(this.albums[Number(card.dataset.index)]);
      }
    });
  }

  /**
   * Show these albums, replacing what was shown.
   *
   * @param {Album[]} albums
   */
  show(albums) {
    this.albums = albums.slice();
    this.container.replaceChildren(...this.albums.map((album, index) => this.card(album, index)));
  }

  /** @returns {boolean} Whether no albums are shown. */
  isEmpty() {
    return this.albums.length === 0;
  }

  /**
   * One album's card.
   *
   * @param {Album} album
   * @param {number} index Its place in the list.
   * @returns {HTMLElement}
   */
  card(album, index) {
    const card = DomBuilder.element('div', 'album');
    card.dataset.index = String(index);
    const image = DomBuilder.element('div', 'image');
    const cover = document.createElement('img');
    cover.src = album.imageUrl;
    cover.alt = `${album.name} album art`;
    const play = DomBuilder.button('play-button', 'Play', AlbumGrid.PLAY_ICON);
    image.append(cover, play);
    const more = DomBuilder.element('div', 'more');
    if (this.showYear && album.year) {
      more.append(DomBuilder.element('time', 'year', album.year), ' • ');
    }
    more.append(DomBuilder.element('span', 'artist', album.artist));
    card.append(image, DomBuilder.element('div', 'name', album.name), more);
    return card;
  }
}
