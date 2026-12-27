"""Makes src/assets/fonts/dm-sans-tabular.woff2: the ten digits of DM Sans, all equally wide.

DM Sans has no tabular figures (its 1 is half as wide as its 0), so running clocks would jitter and columns of numbers
would not line up. Every digit is centred in one column here; weight and optical size keep working. Run it again after
an update of @fontsource-variable/dm-sans:  pip install fonttools brotli  &&  python scripts/tabular-digits.py
"""
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.iup import iup_delta

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "node_modules/@fontsource-variable/dm-sans"
TARGET = ROOT / "src/assets/fonts"
COLUMN = 620            # units of 1000: about the width of a 4, the widest digit that keeps its shape
NARROW = {"zero": 0.94}  # the 0 is wider than the column with air around it

font = TTFont(SOURCE / "files/dm-sans-latin-opsz-normal.woff2")
options = subset.Options(layout_features=[], notdef_outline=True, name_IDs=["*"])
job = subset.Subsetter(options)
job.populate(unicodes=range(ord("0"), ord("9") + 1))
job.subset(font)

glyf, gvar, hmtx, names = font["glyf"], font["gvar"], font["hmtx"], font.getBestCmap()
for code in range(ord("0"), ord("9") + 1):
    name = names[code]
    scale = NARROW.get(name, 1)
    # The last four points are not drawn: the first two of them mark the left and right edge of the column.
    points, control = glyf._getCoordinatesAndControls(name, hmtx.metrics)
    left, right = points[-4][0], points[-3][0]
    shift = (COLUMN - (right - left) * scale) / 2 - left * scale
    moved = [(x * scale + shift, y) for x, y in points[:-4]]

    for change in gvar.variations[name]:
        # Points left out of a variation follow their neighbours: spell them out before anything is moved.
        full = iup_delta(change.coordinates, points, control.endPts) if None in change.coordinates else change.coordinates
        lean = (full[-4][0] + full[-3][0]) * scale / 2  # how far this variation moves the middle of the column
        change.coordinates = [(round(x * scale - lean), round(y)) for x, y in full[:-4]] + [(0, 0)] * 4

    glyf._setCoordinates(name, [(round(x), y) for x, y in moved] + [(0, 0), (COLUMN, 0), points[-2], points[-1]], hmtx.metrics)

for table in ("HVAR", "GDEF", "GPOS", "GSUB"):  # the widths no longer vary, and there is nothing left to substitute
    if table in font:
        del font[table]
for record in font["name"].names:
    if record.nameID in (1, 4, 16):
        record.string = "DM Sans Tabular"
    elif record.nameID in (3, 6):
        record.string = "DMSans-Tabular"

TARGET.mkdir(parents=True, exist_ok=True)
font.flavor = "woff2"
font.save(TARGET / "dm-sans-tabular.woff2")
(TARGET / "LICENSE").write_bytes((SOURCE / "LICENSE").read_bytes())  # OFL 1.1 travels with every changed version
print((TARGET / "dm-sans-tabular.woff2").stat().st_size, "bytes")
