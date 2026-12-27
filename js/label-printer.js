/**
 * LabelPrinter: prints a LabelCopy onto the record's label, as most pressings do it.
 *
 * Above the label's middle band, in its top ink: the record company large, on one line or two,
 * at the largest size that fits, and the made-up catalog number. Below the band, in its bottom
 * ink: title, artist and the side's songs crammed small, all shrinking together until they fit,
 * songs going to two columns when one won't do, and lines squeezed narrower as a last resort;
 * then the copyright line, straight. Last, the label's own side mark. Nothing is printed beyond the print radius, so the text
 * keeps clear of any fine print round the label's rim.
 *
 * It prints into an SVG element whose coordinates are record pixels from the spindle (the view
 * sets its viewBox so). Fitting needs the text measured, so print only while the SVG is shown
 * and its typeface has loaded.
 *
 * A browser view: defines the global LabelPrinter (and module.exports for tests of its
 * line-splitting).
 */
class LabelPrinter {
  static SVG_NS = 'http://www.w3.org/2000/svg';

  /** How much the fine print shrinks at each try, in parts of its full size. */
  static SHRINK_STEP = 0.05;

  /**
   * @param {object} options
   * @param {object} options.layout The label settings: font, printRadiusPx, lineHeightEm,
   *   capHeightEm, companyZonePx, companySizesPx, detailsZonePx, titleSizePx, artistSizePx,
   *   songSizePx, smallestPercent, columnGapPx, catalogAtPx, catalogSizePx, copyrightZonePx,
   *   copyrightSizesPx (see js/config.js).
   * @param {SideDivider} options.divider Says which songs are on which side.
   */
  constructor({ layout, divider }) {
    this.layout = layout;
    this.divider = divider;
  }

  /**
   * Print a label, replacing what was printed before.
   *
   * @param {SVGSVGElement} svg
   * @param {LabelCopy} copy
   * @param {{topInk: string, bottomInk: string, sideMark: SideMark}} label The label it is
   *   printed on (LabelStock).
   * @param {number} [side=1] Which side of the record is up.
   */
  print(svg, copy, label, side = 1) {
    const L = this.layout;
    svg.replaceChildren();
    const make = (tag) => svg.appendChild(svg.ownerDocument.createElementNS(LabelPrinter.SVG_NS, tag));
    const ink = (el, color, weight) => {
      el.setAttribute('font-family', L.font);
      el.setAttribute('text-anchor', 'middle');
      el.setAttribute('fill', color);
      el.setAttribute('font-weight', weight);
      return el;
    };
    this.printCompany(ink(make('text'), label.topInk, 800), copy.company);
    const catalog = ink(make('text'), label.topInk, 600);
    catalog.setAttribute('x', L.catalogAtPx[0]);
    catalog.setAttribute('y', L.catalogAtPx[1]);
    catalog.setAttribute('font-size', L.catalogSizePx);
    catalog.textContent = copy.catalogNumber();
    this.printDetails(ink(make('text'), label.bottomInk, 500), copy, side);
    this.printLine(ink(make('text'), label.bottomInk, 500), copy.copyright().toUpperCase(),
      L.copyrightZonePx, L.copyrightSizesPx);
    for (const piece of label.sideMark.printed(side)) {
      this.printPiece(make('text'), piece);
    }
  }

  /**
   * One piece of the side mark, just where and how the label says.
   *
   * @param {SVGTextElement} el
   * @param {object} piece From SideMark.printed.
   */
  printPiece(el, piece) {
    el.setAttribute('x', piece.atPx[0]);
    el.setAttribute('y', piece.atPx[1]);
    el.setAttribute('font-size', piece.sizePx);
    el.setAttribute('font-weight', piece.weight);
    el.setAttribute('font-family', piece.font);
    el.setAttribute('font-style', piece.italic ? 'italic' : 'normal');
    el.setAttribute('text-anchor', piece.align === 'left' ? 'start' : 'middle');
    el.setAttribute('fill', piece.ink);
    el.textContent = piece.text;
  }

  /**
   * The record company above the band: the largest size that fits, on one line or two.
   *
   * @param {SVGTextElement} el
   * @param {string} company
   */
  printCompany(el, company) {
    el.setAttribute('font-style', 'italic');
    const upper = company.toUpperCase();
    if (!upper) {
      return;
    }
    const sizes = this.layout.companySizesPx;
    let last = null;
    for (let size = Math.max(...sizes); size >= Math.min(...sizes); size -= 1) {
      for (const n of [1, 2]) {
        last = this.layoutRows(LabelPrinter.splitLines(upper, n).map((line) => ({ parts: [line], size, weight: 800 })),
          this.layout.companyZonePx);
        if (this.drawRows(el, last, false)) {
          return;
        }
      }
    }
    this.drawRows(el, last, true);
  }

  /**
   * One line of text in a zone, at the largest size that fits; squeezed at the smallest if it
   * still won't.
   *
   * @param {SVGTextElement} el
   * @param {string} text
   * @param {number[]} zone [top, bottom], from the spindle.
   * @param {number[]} sizes The largest and smallest size, either way round.
   */
  printLine(el, text, zone, sizes) {
    let last = null;
    for (let size = Math.max(...sizes); size >= Math.min(...sizes); size -= 1) {
      last = this.layoutRows([{ parts: [text], size, weight: 500 }], zone);
      if (this.drawRows(el, last, false)) {
        return;
      }
    }
    this.drawRows(el, last, true);
  }

  /**
   * The fine print below the band: title, artist, then the side's songs.
   *
   * @param {SVGTextElement} el
   * @param {LabelCopy} copy
   * @param {number} side
   */
  printDetails(el, copy, side) {
    const L = this.layout;
    const songs = (this.divider.divide(copy.songs)[side - 1] || []).map((s, i) => `${i + 1}. ${s.name} (${LabelPrinter.clockTime(s.seconds)})`);
    const build = (scale, columns) => {
      const rows = [];
      if (copy.title) {
        rows.push({ parts: [copy.title.toUpperCase()], size: L.titleSizePx * scale, weight: 800 });
      }
      if (copy.artist) {
        rows.push({ parts: [copy.artist.toUpperCase()], size: L.artistSizePx * scale, weight: 700 });
      }
      const perColumn = Math.ceil(songs.length / columns);
      for (let i = 0; i < perColumn; i += 1) {
        const parts = columns === 1 ? [songs[i]] : [songs[i], songs[i + perColumn] || ''];
        rows.push({ parts, size: L.songSizePx * scale, weight: 500 });
      }
      return this.layoutRows(rows, L.detailsZonePx);
    };
    let last = null;
    for (let scale = 1; scale >= L.smallestPercent / 100 - 1e-9; scale -= LabelPrinter.SHRINK_STEP) {
      for (const columns of [1, 2]) {
        last = build(scale, columns);
        if (this.drawRows(el, last, false)) {
          return;
        }
      }
    }
    this.drawRows(el, last, true);
  }

  /**
   * Lay rows out centered up and down in a zone, each with the width the print circle allows at
   * its height.
   *
   * @param {{parts: string[], size: number, weight: number}[]} rows
   * @param {number[]} zone [top, bottom], from the spindle.
   * @returns {object[]} The rows, each with its baseline and room.
   */
  layoutRows(rows, [zoneTop, zoneBottom]) {
    const { lineHeightEm, capHeightEm } = this.layout;
    const heights = rows.map((row, i) => (i === 0 ? capHeightEm : lineHeightEm) * row.size);
    const height = heights.reduce((a, b) => a + b, 0);
    let baseline = Math.max(zoneTop, (zoneTop + zoneBottom - height) / 2);
    return rows.map((row, i) => {
      baseline += heights[i];
      const far = Math.max(Math.abs(baseline - capHeightEm * row.size), Math.abs(baseline));
      return { ...row, baseline, room: baseline > zoneBottom ? 0 : this.widthAt(far) };
    });
  }

  /**
   * How wide a line may be at a distance from the spindle, inside the print circle.
   *
   * @param {number} distance
   * @returns {number}
   */
  widthAt(distance) {
    const r = this.layout.printRadiusPx;
    return Math.abs(distance) >= r ? 0 : 2 * Math.sqrt(r * r - distance * distance);
  }

  /**
   * Draw laid-out rows into a text element; a row of two parts is two columns. With `condense`,
   * a part too wide for its room is squeezed to fit.
   *
   * @param {SVGTextElement} el
   * @param {object[]} rows From layoutRows.
   * @param {boolean} condense
   * @returns {boolean} Whether everything fit.
   */
  drawRows(el, rows, condense) {
    const gap = this.layout.columnGapPx;
    el.replaceChildren();
    let fits = true;
    for (const row of rows) {
      const columns = row.parts.length;
      const room = columns === 1 ? row.room : (row.room - gap) / 2;
      row.parts.forEach((part, i) => {
        if (!part) {
          return;
        }
        const span = el.appendChild(el.ownerDocument.createElementNS(LabelPrinter.SVG_NS, 'tspan'));
        span.setAttribute('x', columns === 1 ? 0 : (i === 0 ? -1 : 1) * (room + gap) / 2);
        span.setAttribute('y', row.baseline);
        span.setAttribute('font-size', row.size);
        span.setAttribute('font-weight', row.weight);
        span.textContent = part;
        if (span.getComputedTextLength() > room) {
          fits = false;
          if (condense) {
            span.setAttribute('textLength', Math.max(0, room));
            span.setAttribute('lengthAdjust', 'spacingAndGlyphs');
          }
        }
      });
    }
    return fits;
  }

  /**
   * Split words into n lines of about equal length (the longest line as short as it can be).
   *
   * @param {string} text
   * @param {number} n 1 or 2.
   * @returns {string[]}
   */
  static splitLines(text, n) {
    const words = text.split(/\s+/).filter(Boolean);
    if (n === 1 || words.length < 2) {
      return [words.join(' ')];
    }
    let best = null;
    for (let i = 1; i < words.length; i += 1) {
      const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      const longest = Math.max(...lines.map((l) => l.length));
      if (!best || longest < best.longest) {
        best = { lines, longest };
      }
    }
    return best.lines;
  }

  /**
   * Seconds as m:ss, as a label lists a song's length.
   *
   * @param {number} seconds
   * @returns {string}
   */
  static clockTime(seconds) {
    const whole = Math.round(Math.max(0, seconds));
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = LabelPrinter;
}
