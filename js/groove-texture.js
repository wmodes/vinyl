/**
 * GrooveTexture: draws the record's grooves, once, on a canvas the size of the record.
 *
 * Fine rings from the label out to the edge, each a run of arcs of random brightness: white
 * (no change) down to a little darker. The view turns the canvas with the record and multiplies
 * it over the vinyl, so the rings vanish on the black and break up the reflection's light, as
 * real grooves do.
 *
 * Usable in the browser as a plain script (defines the global GrooveTexture) and in Node for
 * tests (module.exports).
 */
class GrooveTexture {
  /**
   * Draw the rings.
   *
   * @param {CanvasRenderingContext2D} context The canvas's 2D context.
   * @param {object} grooves
   * @param {number} grooves.centerPx The spindle, from the canvas's top and left.
   * @param {number[]} grooves.radiiPx [inner, outer] radius of the grooved band.
   * @param {number} grooves.spacingPx Ring to ring.
   * @param {number} grooves.darkestPercent How much a ring may darken the light.
   * @param {number[]} grooves.arcDeg [shortest, longest] arc of one brightness.
   * @param {Function} [random=Math.random]
   */
  static draw(context, { centerPx, radiiPx, spacingPx, darkestPercent, arcDeg }, random = Math.random) {
    const [inner, outer] = radiiPx;
    const [shortest, longest] = arcDeg.map((deg) => deg * Math.PI / 180);
    context.lineWidth = spacingPx;
    for (let r = inner; r <= outer; r += spacingPx) {
      let start = random() * 2 * Math.PI;
      const end = start + 2 * Math.PI;
      while (start < end) {
        const span = shortest + random() * (longest - shortest);
        const light = Math.round(255 * (1 - darkestPercent / 100 * random()));
        context.strokeStyle = `rgb(${light},${light},${light})`;
        context.beginPath();
        context.arc(centerPx, centerPx, r, start, Math.min(start + span, end));
        context.stroke();
        start += span;
      }
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = GrooveTexture;
}
