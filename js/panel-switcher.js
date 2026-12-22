/**
 * PanelSwitcher: shows one of the main panels (home, albums, turntable) and lights its button.
 *
 * A browser view: defines the global PanelSwitcher.
 */
class PanelSwitcher {
  /**
   * @param {object} options
   * @param {NodeList|HTMLElement[]} options.buttons The panel buttons; each names its panel in
   *   data-ctr.
   * @param {Object<string, HTMLElement>} options.panels The panels, by name.
   * @param {Function} [options.onShow] Called with the panel's name after it is shown.
   */
  constructor({ buttons, panels, onShow = () => {} }) {
    this.buttons = Array.from(buttons);
    this.panels = panels;
    this.onShow = onShow;
    this.buttons.forEach((button) => {
      button.addEventListener('click', () => this.show(button.dataset.ctr));
    });
  }

  /**
   * Show one panel and hide the rest.
   *
   * @param {string} name A panel's name.
   */
  show(name) {
    if (!this.panels[name]) {
      console.warn('PanelSwitcher: no such panel.');
      return;
    }
    Object.entries(this.panels).forEach(([panelName, panel]) => {
      panel.style.display = panelName === name ? '' : 'none';
    });
    this.buttons.forEach((button) => button.classList.toggle('active', button.dataset.ctr === name));
    this.onShow(name);
  }
}
