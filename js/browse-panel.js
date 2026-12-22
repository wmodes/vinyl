/**
 * BrowsePanel: the Browse panel. Before the visit's first search it shows the last few searches
 * as a matrix of covers, one untitled row each, holding that search's top albums; once
 * the listener searches, it shows that search's results in full, until the next search.
 *
 * A browser view: defines the global BrowsePanel. Needs the globals DomBuilder and ValueCheck.
 */
class BrowsePanel {
  /**
   * @param {object} options
   * @param {HTMLElement} options.saved The saved searches' section.
   * @param {HTMLElement} options.savedRows Where the saved searches' rows go.
   * @param {HTMLElement} options.hint The line shown when no searches are saved.
   * @param {HTMLElement} options.results The search results' section.
   * @param {AlbumGrid} options.resultsGrid The search results.
   * @param {Function} options.makeGrid Takes a row's element; returns an AlbumGrid for it.
   * @param {number} options.albumsPerRow How many albums each saved search's row shows.
   */
  constructor({ saved, savedRows, hint, results, resultsGrid, makeGrid, albumsPerRow }) {
    this.saved = saved;
    this.savedRows = savedRows;
    this.hint = hint;
    this.results = results;
    this.resultsGrid = resultsGrid;
    this.makeGrid = makeGrid;
    this.albumsPerRow = ValueCheck.wholeNumber(albumsPerRow, {
      name: 'BrowsePanel albumsPerRow', min: 1, max: 10, fallback: 6,
    });
  }

  /**
   * Show the saved searches, newest first, or the hint when there are none.
   *
   * @param {{query: string, albums: Album[]}[]} searches
   */
  showSaved(searches) {
    this.savedRows.replaceChildren(...searches.map((search) => this.row(search)));
    BrowsePanel.reveal(this.hint, searches.length === 0);
    BrowsePanel.reveal(this.saved, true);
    BrowsePanel.reveal(this.results, false);
  }

  /**
   * Show a search's results in full, in place of the saved searches.
   *
   * @param {Album[]} albums
   */
  showResults(albums) {
    this.resultsGrid.show(albums);
    BrowsePanel.reveal(this.saved, false);
    BrowsePanel.reveal(this.results, true);
  }

  /** @returns {boolean} Whether a search has been shown this visit. */
  hasResults() {
    return !this.resultsGrid.isEmpty();
  }

  /**
   * One saved search's row: its top albums.
   *
   * @param {{query: string, albums: Album[]}} search
   * @returns {HTMLElement}
   */
  row(search) {
    const covers = DomBuilder.element('div', 'shelf-row');
    this.makeGrid(covers).show(search.albums.slice(0, this.albumsPerRow));
    return covers;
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
}
