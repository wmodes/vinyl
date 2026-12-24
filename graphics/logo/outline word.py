"""Outline a word in Figtree at a set weight, kerned, as one SVG path."""
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
import uharfbuzz as hb

font_path, word, weight, tracking_em, out = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]), sys.argv[5]
blob = hb.Blob.from_file_path(font_path)
face = hb.Face(blob)
hbfont = hb.Font(face)
hbfont.set_variations({'wght': weight})
buf = hb.Buffer()
buf.add_str(word)
buf.guess_segment_properties()
hb.shape(hbfont, buf, {'kern': True, 'liga': True})

font = instantiateVariableFont(TTFont(font_path), {'wght': weight})
upem = font['head'].unitsPerEm
glyphs = font.getGlyphSet()
order = font.getGlyphOrder()
ascent = font['hhea'].ascent
pen = SVGPathPen(glyphs)
x = 0
for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
    name = order[info.codepoint]
    # Flip y (font units go up, SVG goes down) and move to the pen position.
    glyphs[name].draw(TransformPen(pen, (1, 0, 0, -1, x + pos.x_offset, ascent - pos.y_offset)))
    x += pos.x_advance + tracking_em * upem
x -= tracking_em * upem
# Tight box: the word's ink, from the outlines' bounds.
from fontTools.pens.boundsPen import BoundsPen
bp = BoundsPen(glyphs)
x2 = 0
for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
    name = order[info.codepoint]
    glyphs[name].draw(TransformPen(bp, (1, 0, 0, -1, x2 + pos.x_offset, ascent - pos.y_offset)))
    x2 += pos.x_advance + tracking_em * upem
xmin, ymin, xmax, ymax = bp.bounds
w, h = xmax - xmin, ymax - ymin
svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="%.0f %.0f %.0f %.0f">'
       '<path fill="#fff" d="%s"/></svg>\n') % (xmin, ymin, w, h, pen.getCommands())
open(out, 'w').write(svg)
print('box %.0f x %.0f (upem %d), path %d chars' % (w, h, upem, len(pen.getCommands())))
