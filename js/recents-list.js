/**
 * RecentsList: shows the recently played albums in the side panel; clicking one picks it.
 *
 * Built with DOM calls, so an album's name is always shown as text, never read as markup.
 *
 * A browser view: defines the global RecentsList. Needs the global DomBuilder.
 */
class RecentsList {
  /**
   * @param {object} options
   * @param {HTMLElement} options.container Where the list goes.
   * @param {Function} options.onPick Called with the Album clicked.
   */
  constructor({ container, onPick }) {
    this.container = container;
    this.onPick = onPick;
    this.albums = [];
    // One listener for all items, attached once.
    this.container.addEventListener('click', (event) => {
      const item = event.target.closest('.recent-item');
      if (item && this.container.contains(item)) {
        this.onPick(this.albums[Number(item.dataset.index)]);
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
    this.container.replaceChildren(...this.albums.map((album, index) => this.item(album, index)));
  }

  /**
   * One album's entry.
   *
   * @param {Album} album
   * @param {number} index Its place in the list.
   * @returns {HTMLElement}
   */
  item(album, index) {
    const item = DomBuilder.element('div', 'recent-item');
    item.dataset.index = String(index);
    const image = DomBuilder.element('div', 'recent-image');
    const cover = document.createElement('img');
    cover.src = album.imageUrl;
    cover.alt = `${album.name} album art`;
    image.append(cover);
    const info = DomBuilder.element('div', 'recent-info');
    info.append(
      DomBuilder.element('div', 'recent-name', album.name),
      DomBuilder.element('div', 'recent-artist', album.artist),
    );
    item.append(image, info);
    return item;
  }
}
