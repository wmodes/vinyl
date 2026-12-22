/**
 * DomBuilder: makes page elements for the views.
 *
 * Text always goes in as text (textContent), never as markup, so names from Spotify can never
 * break the page or run as code.
 *
 * A browser helper: defines the global DomBuilder.
 */
class DomBuilder {
  /**
   * An element with a class and, optionally, text.
   *
   * @param {string} tag
   * @param {string} className
   * @param {string} [text]
   * @returns {HTMLElement}
   */
  static element(tag, className, text) {
    const el = document.createElement(tag);
    el.className = className;
    if (text !== undefined) {
      el.textContent = text;
    }
    return el;
  }

  /**
   * A button with a class, a tooltip and an icon.
   *
   * @param {string} className
   * @param {string} title The tooltip.
   * @param {string} iconPath The icon's SVG path, in a 24 by 24 box.
   * @returns {HTMLButtonElement}
   */
  static button(className, title, iconPath) {
    const button = DomBuilder.element('button', className);
    button.type = 'button';
    button.title = title;
    button.setAttribute('aria-label', title);
    button.append(DomBuilder.icon(iconPath));
    return button;
  }

  /**
   * A 24 by 24 SVG icon drawn in the current text color.
   *
   * @param {string} path The SVG path.
   * @returns {SVGElement}
   */
  static icon(path) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('height', '24');
    svg.setAttribute('width', '24');
    svg.setAttribute('viewBox', '0 0 24 24');
    const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    shape.setAttribute('d', path);
    svg.append(shape);
    return svg;
  }

  /**
   * Swap an icon's drawing.
   *
   * @param {HTMLElement} holder The element holding the icon.
   * @param {string} path The new SVG path.
   */
  static setIcon(holder, path) {
    const shape = holder.querySelector('path');
    if (shape) {
      shape.setAttribute('d', path);
    }
  }
}
