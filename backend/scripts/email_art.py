"""Draws the picture at the top of each IntelliHire email.

    python scripts/email_art.py            every picture, into apps/common/templates/email/art/
    python scripts/email_art.py selected   only the ones named

One idea runs through all of them: a row of the thing the email is about, with yours brought forward in the middle.
Only Pillow is needed. A new email type gets a function here with `@picture(...)`, and its name goes to `compose(picture=...)`.
"""
import math
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "apps" / "common" / "templates" / "email" / "art"
W, H = 580, 232  # the size in the email; saved at twice that, drawn at six times
FINE, SAVED = 6, 2

INK, WHITE, ORANGE, DEEP = "#0D0D0D", "#FFFFFF", "#FF5A1F", "#D9430D"
STONE, STONE_SIDE, STONE_LINE = "#E9E5DE", "#D3CDC3", "#8C857B"

# The ground of a picture, and how the quiet things around the main one look on it: (face, side, outline).
GROUNDS = {
    "paper": ("#F1EFEA", ("#F9F8F5", "#E4E0D8", "#C6BFB4")),
    "peach": ("#FFE6D9", ("#FFF4EE", "#FBD0BC", "#EDAE92")),
    "orange": ("#FF5A1F", ("#FF7F50", "#EE4A10", "#C93C0A")),
    "ink": ("#0D0D0D", ("#1D1B1A", "#141312", "#46413D")),
}
PICTURES = {}


def picture(ground):
    def add(draw):
        PICTURES[draw.__name__.replace("_", "-")] = (ground, draw)
        return draw

    return add


# --- Flat shapes, as lists of points --------------------------------------------------------------------------------
def rrect(x0, y0, x1, y1, r=0, n=8):
    if not r:
        return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    corners = [(x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)]
    return [
        (cx + r * math.cos(math.radians(a + 90 * i / n)), cy + r * math.sin(math.radians(a + 90 * i / n)))
        for cx, cy, a in corners
        for i in range(n + 1)
    ]


def arc(cx, cy, r, a0=0, a1=360, n=64):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def circle(cx, cy, r, n=64):
    return arc(cx, cy, r, n=n)[:-1]


def mix(a, b, share):
    a, b = ([int(c[i:i + 2], 16) for i in (1, 3, 5)] for c in (a, b))
    return "#" + "".join(f"{round(x + (y - x) * share):02X}" for x, y in zip(a, b))


def hull(points):
    points = sorted(set(points))

    def half(pts):
        out = []
        for p in pts:
            while len(out) > 1 and (out[-1][0] - out[-2][0]) * (p[1] - out[-2][1]) <= (out[-1][1] - out[-2][1]) * (p[0] - out[-2][0]):
                out.pop()
            out.append(p)
        return out[:-1]

    return half(points) + half(points[::-1])


# --- The scene: x runs to the lower right, y to the lower left, z up --------------------------------------------------
class Scene:
    def __init__(self, ground, cx=W / 2, cy=H / 2):
        self.colour, self.quiet = GROUNDS[ground]
        self.cx, self.cy, self.lw = cx, cy, 1.5
        self.dark = ground == "ink"
        self.line = "#6B645D" if self.dark else INK
        self.image = Image.new("RGB", (W * FINE, H * FINE), self.colour)
        self.pen = ImageDraw.Draw(self.image)

    def at(self, x, y, z=0):
        return self.cx + (x - y) * 0.866, self.cy + (x + y) * 0.5 - z

    # Drawing straight on the picture
    def fill(self, points, colour):
        self.pen.polygon([(x * FINE, y * FINE) for x, y in points], fill=colour)

    def stroke(self, points, colour=None, width=None, closed=False):
        colour, width = colour or self.line, (width or self.lw) * FINE
        points = [(x * FINE, y * FINE) for x, y in (points + points[:1] if closed else points)]
        self.pen.line(points, fill=colour, width=round(width), joint="curve")
        for x, y in points if len(points) < 12 else (points[0], points[-1]):
            self.pen.ellipse((x - width / 2, y - width / 2, x + width / 2, y + width / 2), fill=colour)

    def shadow(self, footprint, z=0, blur=5, depth=0.16, shift=(6, 10)):
        """A soft shadow on the ground under a footprint of (x, y) points."""
        small = 2
        mask = Image.new("L", (W * small, H * small), 0)
        spots = [self.at(x + shift[0], y + shift[1], z) for x, y in footprint]
        ImageDraw.Draw(mask).polygon([(x * small, y * small) for x, y in spots], fill=round(255 * (0.6 if self.dark else depth)))
        mask = mask.filter(ImageFilter.GaussianBlur(blur * small)).resize(self.image.size, Image.BILINEAR)
        self.image.paste(Image.new("RGB", self.image.size, "#000000" if self.dark else mix(self.colour, "#3A1200", 0.75)), (0, 0), mask)

    # Solids
    def solid(self, ring, push, face, side, line=None, width=None):
        """A flat ring of (x, y, z) points pushed along a vector. `face` colours its end, `side` the walls around it."""
        line, ahead = line or self.line, sum(push) > 0
        front = [tuple(a + b for a, b in zip(p, push)) for p in ring] if ahead else ring
        back = ring if ahead else [tuple(a + b for a, b in zip(p, push)) for p in ring]
        f, b = [self.at(*p) for p in front], [self.at(*p) for p in back]
        area = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(f, f[1:] + f[:1]))
        dx, dy = b[0][0] - f[0][0], b[0][1] - f[0][1]
        n = len(f)
        # A wall is seen when the back edge lies outside the front face there.
        seen = [((q[0] - p[0]) * dy - (q[1] - p[1]) * dx) * area < 0 for p, q in zip(f, f[1:] + f[:1])]
        for i in sorted((i for i in range(n) if seen[i]), key=lambda i: sum(back[i]) + sum(back[(i + 1) % n])):
            j = (i + 1) % n
            ex, ey = f[j][0] - f[i][0], f[j][1] - f[i][1]
            lean = abs(math.atan2(ey, ex)) / math.pi if area > 0 else abs(math.atan2(-ey, -ex)) / math.pi
            self.fill([f[i], f[j], b[j], b[i]], mix(side, "#000000", 0.08 * lean) if line == self.line else mix(side, line, 0.22 * lean))
        for i in range(n):
            j, h = (i + 1) % n, (i - 1) % n
            if seen[i]:
                self.stroke([b[i], b[j]], line, width)
            if seen[i] != seen[h] or (seen[i] and seen[h] and self._sharp(f[h], f[i], f[j])):
                self.stroke([f[i], b[i]], line, width)
        self.fill(f, face)
        self.stroke(f, line, width, closed=True)

    @staticmethod
    def _sharp(a, b, c):
        turn = math.atan2(c[1] - b[1], c[0] - b[0]) - math.atan2(b[1] - a[1], b[0] - a[0])
        return abs((turn + math.pi) % (2 * math.pi) - math.pi) > 0.6

    def slab(self, x, y, z, w, d, h, r=0, face=WHITE, side=STONE, line=None, width=None, shadow=False):
        """Lies on the ground: w along x, d along y, h up; (x, y) is its middle."""
        ring = rrect(x - w / 2, y - d / 2, x + w / 2, y + d / 2, r)
        if shadow:
            self.shadow(ring)
        self.solid([(px, py, z) for px, py in ring], (0, 0, h), face, side, line, width)

    def panel(self, x, y, z, shape, t=4, face=WHITE, side=STONE, line=None, width=None, right=False):
        """Stands up, `shape` in (across, up) points around x, y. It faces left-front, or right-front with `right`."""
        if right:
            self.solid([(x, y - u, z + v) for u, v in shape], (t, 0, 0), face, side, line, width)
            return lambda u, v: self.at(x + t, y - u, z + v)
        self.solid([(x + u, y, z + v) for u, v in shape], (0, t, 0), face, side, line, width)
        return lambda u, v: self.at(x + u, y + t, z + v)

    def top(self, x, y, z):
        """A drawing plane that lies flat; (u, v) follow x and y."""
        return lambda u, v: self.at(x + u, y + v, z)

    def lay(self, x, y, z):
        """Flat on the ground as well, but (u, v) run across and down the picture, so a sign reads straight."""
        cx, cy = self.at(x, y, z)
        return lambda u, v: (cx + u, cy + v * 0.6)

    def on(self, plane, points, colour, fill=False, width=None, closed=False):
        points = [plane(*p) for p in points]
        self.fill(points, colour) if fill else self.stroke(points, colour, width, closed)

    def ball(self, x, y, z, r, colour, line=None):
        cx, cy = self.at(x, y, z)
        self.fill(circle(cx, cy, r), colour)
        self.stroke(circle(cx, cy, r), line, closed=True)

    def person(self, x, y, colour=WHITE, side=None, line=None, z=0, size=1.0, shadow=True):
        s = size
        if shadow:
            self.shadow(circle(x, y, 11 * s, 24), z=z, blur=3)
        foot, neck = [self.at(px, py, z) for px, py in circle(x, y, 11 * s, 48)], [self.at(px, py, z + 27 * s) for px, py in circle(x, y, 5 * s, 48)]
        body = hull(foot + neck)
        self.fill(body, colour)
        if side:
            cx = self.at(x, y)[0]
            self.fill(hull([p for p in foot + neck if p[0] >= cx + 1.5 * s]), side)
        self.stroke(body, line, closed=True)
        hx, hy = self.at(x, y, z + 34 * s)
        self.fill(circle(hx, hy, 8.5 * s), colour)
        self.stroke(circle(hx, hy, 8.5 * s), line, closed=True)

    # Things that come back in several pictures
    def tick(self, plane, u, v, size, colour=INK, width=3.4):
        self.on(plane, [(u - size * 0.5, v), (u - size * 0.12, v - size * 0.38), (u + size * 0.55, v + size * 0.42)], colour, width=width)

    def disc(self, x, y, z, r, face, side, t=5, line=None, right=False):
        return self.panel(x, y, z, circle(0, 0, r), t, face, side, line, right=right)

    def cv(self, plane, w, h, ink=INK, soft="#CFC9BF", accent=ORANGE, up=1):
        """What is printed on a CV: a face, a name and lines. `up` is -1 where v runs downwards."""
        y = (lambda v: v) if up == 1 else (lambda v: h - v)
        self.on(plane, circle(w * 0.24, y(h * 0.80), w * 0.115, 32), accent, fill=True)
        self.on(plane, [(w * 0.46, y(h * 0.845)), (w * 0.84, y(h * 0.845))], ink, width=2.4)
        self.on(plane, [(w * 0.46, y(h * 0.755)), (w * 0.70, y(h * 0.755))], soft, width=2)
        for i, end in enumerate((0.86, 0.72, 0.86, 0.60)):
            v = h * (0.58 - i * 0.125)
            self.on(plane, [(w * 0.14, y(v)), (w * end, y(v))], soft, width=2)

    def sheet(self, x, y, z=0, w=62, d=80, quiet=False, face=WHITE, side=STONE, line=None, shadow=True, accent=ORANGE, ink=INK, soft="#CFC9BF"):
        """A CV lying flat, its top towards the back."""
        if quiet:
            f, s, l = self.quiet
            self.slab(x, y, z, w, d, 3, 5, f, s, l)
            self.cv(self.top(x - w / 2, y - d / 2, z + 3), w, d, l, mix(f, l, 0.55), mix(f, l, 0.75), up=-1)
            return
        self.slab(x, y, z, w, d, 3.5, 5, face, side, line, shadow=shadow)
        self.cv(self.top(x - w / 2, y - d / 2, z + 3.5), w, d, ink, soft, accent, up=-1)

    def envelope(self, x, y, z=0, w=92, d=62, quiet=False, face=WHITE, side=STONE, line=None, h=6, shadow=True):
        if quiet:
            face, side, line = self.quiet
        self.slab(x, y, z, w, d, h, 5, face, side, line, shadow=shadow and not quiet)
        top = self.top(x, y, z + h)
        self.on(top, [(-w / 2 + 2, -d / 2 + 2), (0, d * 0.10), (w / 2 - 2, -d / 2 + 2)], line or self.line)

    def building(self, x, y, h, w=46, d=46, face=WHITE, side=STONE, line=None, window="#CFC9BF", lit=(), rows=None, door=INK, shadow=True):
        if shadow:
            self.shadow(rrect(x - w / 2, y - d / 2, x + w / 2, y + d / 2), blur=6)
        self.slab(x, y, 0, w, d, h, 2, face, side, line)
        rows = rows or int((h - 22) // 15)
        left, right = (lambda u, v: self.at(x + u, y + d / 2, v)), (lambda u, v: self.at(x + w / 2, y - u, v))
        for wall, span in ((left, w), (right, d)):
            for row in range(rows):
                for col in range(3):
                    u, v = -span / 2 + span * (0.16 + 0.26 * col), h - 13 - row * 15
                    colour = ORANGE if (wall is right, row, col) in lit else window
                    self.on(wall, rrect(u, v - 5, u + span * 0.17, v + 3), colour, fill=True)
        self.on(left, rrect(-5, 0.6, 5, 14, 0), door, fill=True)

    def lock(self, x, y, z=0, quiet=False, face=ORANGE, side=DEEP, line=None, metal=WHITE, open_=False, mark=INK):
        if quiet:
            face, side, line = self.quiet
            metal, mark = face, line
        lift = 13 if open_ else 0
        outer = [(-17, 40), *[(17 * math.cos(math.radians(a)), 58 + 17 * math.sin(math.radians(a))) for a in range(180, -1, -10)], (17, 40 if not open_ else 47)]
        inner = [(10, 40 if not open_ else 47), *[(10 * math.cos(math.radians(a)), 58 + 10 * math.sin(math.radians(a))) for a in range(0, 181, 10)], (-10, 40)]
        self.panel(x, y + 6, z + lift, outer + inner, 7, metal, mix(metal, "#000000", 0.18), line)
        body = self.panel(x, y, z, rrect(-29, 0, 29, 48, 8), 20, face, side, line)
        self.on(body, circle(0, 27, 5.5, 32), mark, fill=True)
        self.on(body, [(0, 24), (0, 14)], mark, width=4.2)

    def bubble(self, x, y, z, w=64, h=42, face=WHITE, side=STONE, line=None, t=6, lines=(0.72, 0.46), ink="#CFC9BF", tail=-1, right=False):
        u = tail * w * 0.22
        shape = rrect(-w / 2, 0, w / 2, h, 9)
        # The tail goes between the two bottom corners.
        low = [(u - 7, 0), (u - 7 + 7 * tail, -10), (u + 6, 0)] if tail < 0 else [(u - 6, 0), (u + 7, -10), (u + 7, 0)]
        shape = shape[-9:] + low + shape[:-9]
        plane = self.panel(x, y, z, shape, t, face, side, line, right=right)
        for i, share in enumerate(lines):
            v = h * 0.66 - i * 11
            self.on(plane, [(-w * 0.34, v), (-w * 0.34 + w * 0.68 * share, v)], ink, width=2.6)
        return plane

    def warning(self, x, y, z, size=30, face=ORANGE, side=DEEP, mark=INK, line=None, right=False):
        s = size
        plane = self.panel(x, y, z, _rounded([(-s, 0), (s, 0), (0, s * 1.75)], 6), 7, face, side, line, right=right)
        self.on(plane, [(0, s * 1.02), (0, s * 0.58)], mark, width=4.6)
        self.on(plane, circle(0, s * 0.30, 2.8, 24), mark, fill=True)

    def save(self, name):
        small = self.image.resize((W * SAVED, H * SAVED), Image.LANCZOS)
        OUT.mkdir(parents=True, exist_ok=True)
        small.quantize(255, method=Image.Quantize.MAXCOVERAGE, kmeans=6, dither=Image.Dither.NONE).save(OUT / f"{name}.png", optimize=True)


def _rounded(points, r, n=6):
    out = []
    for i, p in enumerate(points):
        a, b = points[i - 1], points[(i + 1) % len(points)]
        ends = []
        for q in (a, b):
            far = math.dist(p, q)
            ends.append((p[0] + (q[0] - p[0]) * r / far, p[1] + (q[1] - p[1]) * r / far))
        for k in range(n + 1):
            t = k / n
            out.append(tuple((1 - t) ** 2 * ends[0][j] + 2 * t * (1 - t) * p[j] + t * t * ends[1][j] for j in (0, 1)))
    return out


def row(step, count, first=None):
    """Places to the left and right of the middle, `first` away and then every `step`: across the picture, x grows as y shrinks."""
    for i in sorted((i for i in range(-count, count + 1) if i), key=abs, reverse=True):
        far = math.copysign((first or step) + (abs(i) - 1) * step, i)
        yield i, far, -far


# --- The account ----------------------------------------------------------------------------------------------------
@picture("ink")
def verify(s):
    s.cy = 128
    for _, x, y in row(84, 3):
        s.envelope(x, y, quiet=True)
    s.envelope(0, 0, w=104, d=70, h=8)
    plane = s.panel(-2, -6, 8, rrect(-38, 0, 38, 62, 7), 5, ORANGE, DEEP, INK)
    for i in range(6):
        s.on(plane, rrect(-31 + i * 10.7, 15, -23 + i * 10.7, 30, 2), INK, fill=True)
    s.tick(plane, 0, 45, 17, width=4)


@picture("ink")
def password(s):
    s.cy = 150
    for _, x, y in row(76, 4):
        s.lock(x, y, quiet=True)
    s.lock(-8, 0, open_=True, line=INK)
    # The key, in front
    x, y = 46, 34
    s.panel(x, y, 0, circle(0, 17, 17, 48), 7, WHITE, STONE, INK)
    s.panel(x, y, 0, rrect(16, 13, 70, 21), 7, WHITE, STONE, INK)
    for u in (50, 61):
        s.panel(x, y, 0, rrect(u, 3, u + 6, 14), 7, WHITE, STONE, INK)
    plane = s.panel(x, y, 0, rrect(16, 13, 70, 21), 7, WHITE, STONE, INK)
    s.on(plane, circle(0, 17, 6.5, 32), s.colour, fill=True)


# --- The company ----------------------------------------------------------------------------------------------------
STREET = ((-4, 84), (-3, 60), (-2, 104), (-1, 62), (1, 78), (2, 56), (3, 108), (4, 70))


def street(s, step=57):
    for i, h in STREET:
        face, side, line = s.quiet
        s.building(i * step, -i * step, h, w=44, d=44, face=face, side=side, line=line, window=mix(face, line, 0.45), door=line, shadow=False)


@picture("paper")
def company_received(s):
    s.cy = 157
    street(s)
    s.building(0, 0, 92, w=54, d=54)
    s.shadow(circle(56, 42, 18, 32), blur=4)
    face = s.disc(48, 40, 30, 25, ORANGE, DEEP, t=7)
    s.on(face, circle(0, 0, 19, 48), WHITE, fill=True)
    s.on(face, circle(0, 0, 19, 48), INK, closed=True)
    s.on(face, [(0, 12), (0, 0), (9, -5)], INK, width=3)


@picture("peach")
def company_review(s):
    s.cy = 157
    street(s)
    s.building(0, 0, 92, w=54, d=54, lit={(False, 1, 1)})
    # A magnifier in front of it
    s.panel(34, 52, 44, [(16, -21), (22, -15), (43, -36), (37, -42)], 6, INK, INK)
    glass = s.disc(34, 52, 44, 28, WHITE, STONE, t=6)
    s.on(glass, circle(0, 0, 21, 48), "#FFF4EE", fill=True)
    s.on(glass, circle(0, 0, 21, 48), INK, closed=True)
    for u in (-13, 1):
        s.on(glass, rrect(u, -10, u + 9, 4), ORANGE if u > 0 else "#CFC9BF", fill=True)
    s.on(glass, [(-12, 11), (12, 11)], "#CFC9BF", width=2)


@picture("peach")
def company_again(s):
    s.cy = 157
    street(s)
    s.building(0, 0, 92, w=54, d=54)
    s.shadow(circle(56, 42, 18, 32), blur=4)
    face = s.disc(48, 40, 30, 27, ORANGE, DEEP, t=7)
    s.on(face, arc(0, 0, 14, 60, 350, 40), INK, width=4)
    s.on(face, [(8, 24), (7, 12), (19, 10)], INK, width=4)


@picture("orange")
def company_approved(s):
    s.cy = 157
    street(s)
    s.building(0, 0, 92, w=54, d=54, lit={(side, r, c) for side in (True, False) for r in range(4) for c in range(3)})
    s.shadow(circle(56, 42, 18, 32), blur=4)
    face = s.disc(48, 40, 32, 28, INK, INK, t=8, line=INK)
    s.on(face, circle(0, 0, 28, 48), "#3B1405", closed=True)
    s.tick(face, 0, 0, 26, WHITE, 5)


@picture("paper")
def company_correct(s):
    s.cy = 124
    for _, x, y in row(66, 4):
        s.sheet(x, y, quiet=True)
    s.sheet(0, 0, z=14, w=80, d=100, accent=INK)
    top = s.top(-40, -50, 17.5)
    s.on(top, rrect(8, 57, 66, 67, 3), ORANGE, fill=True)
    # A pencil on the line to correct
    a, b = s.at(24, 14, 20), s.at(24, 14, 84)
    lean = 26
    tip, low, high, end = a, (a[0] + lean * 0.2, a[1] - 13), (b[0] + lean, b[1] + 4), (b[0] + lean * 1.12, b[1] - 6)
    s.stroke([low, high], INK, 11.5)
    s.stroke([low, high], ORANGE, 8.6)
    s.stroke([high, end], INK, 11.5)
    s.stroke([high, end], WHITE, 8.6)
    s.fill([tip, (low[0] - 5.4, low[1] - 1), (low[0] + 5.4, low[1] + 1.5)], WHITE)
    s.stroke([tip, (low[0] - 5.4, low[1] - 1), (low[0] + 5.4, low[1] + 1.5)], INK, closed=True)


def badge(s, x, y, z=0, quiet=False, face=WHITE, side=STONE, line=None, spot=ORANGE, ink=INK, soft="#CFC9BF", strap=INK):
    if quiet:
        face, side, line = s.quiet
        spot, ink, soft, strap = mix(face, line, 0.6), line, mix(face, line, 0.5), line
    plane = s.panel(x, y, z, rrect(-27, 0, 27, 72, 8), 5, face, side, line)
    s.on(plane, rrect(-8, 62, 8, 66, 2), strap, fill=True)
    s.on(plane, circle(0, 42, 11, 40), spot, fill=True)
    s.on(plane, [(-15, 21), (15, 21)], ink, width=2.8)
    s.on(plane, [(-9, 12), (9, 12)], soft, width=2.4)
    return plane


@picture("peach")
def team_invitation(s):
    s.cy = 150
    for i, x, y in row(46, 6, 56):
        s.shadow(rrect(x - 27, y, x + 27, y + 6), blur=3, depth=0.08)
        badge(s, x, y, quiet=True)
    s.shadow(rrect(-27, 24, 27, 34), blur=6)
    lift = 12
    plane = badge(s, 16, 26, lift, face=ORANGE, side=DEEP, spot=WHITE, ink=INK, soft=INK)
    for u in (-6, 6):
        s.stroke([plane(u * 0.6, 64), (plane(0, 64)[0] + u * 3.4, -4)], INK, 4.4)
        s.stroke([plane(u * 0.6, 64), (plane(0, 64)[0] + u * 3.4, -4)], WHITE, 1.8)
    s.on(plane, [(0, 48), (0, 36)], ORANGE, width=3)
    s.on(plane, [(-6, 42), (6, 42)], ORANGE, width=3)


# --- The application ------------------------------------------------------------------------------------------------
@picture("paper")
def application_received(s):
    s.cy = 164
    face, side, line = s.quiet
    # A long drawer of CVs that runs out of the picture on both sides; yours goes in.
    for i in range(-9, 10):
        if i == 0:
            continue
        x = i * 27
        s.panel(x, -x, 0, rrect(-24, 0, 24, 62, 5), 3, face, side, line)
        plane = lambda u, v, x=x: s.at(x + u, -x + 3, v)  # noqa: E731
        s.on(plane, circle(-13, 48, 5, 24), mix(face, line, 0.7), fill=True)
        s.on(plane, [(-3, 50), (15, 50)], line, width=2)
    plane = s.panel(0, 0, 22, rrect(-34, 0, 34, 84, 6), 5, WHITE, STONE)
    s.cv(lambda u, v: plane(u - 34, v), 68, 84)
    top, low = s.at(0, 26, 34)[1], s.at(0, 32, 30)[1]
    s.fill([(0, top), (W, top), (W, H), (0, H)], INK)
    s.fill([(0, top), (W, top), (W, low), (0, low)], "#33302C")
    s.fill(rrect(W / 2 - 34, low + 17, W / 2 + 34, low + 35, 5), WHITE)
    s.stroke([(W / 2 - 22, low + 26), (W / 2 + 8, low + 26)], INK, 3)
    s.fill(circle(W / 2 + 21, low + 26, 4.5), ORANGE)


def microphone(s, x, y, line=None):
    s.shadow(circle(x, y, 22, 32), blur=5)
    s.solid([(px, py, 0) for px, py in circle(x, y, 21, 48)], (0, 0, 5), INK, INK, "#3B3632" if s.dark else INK)
    a, b = s.at(x, y, 5), s.at(x, y, 46)
    s.stroke([a, b], INK, 5)
    cx, cy = s.at(x, y, 78)
    s.stroke([(cx + 25 * math.cos(math.radians(t)), cy + 4 + 29 * math.sin(math.radians(t))) for t in range(0, 181, 6)], INK, 4)
    body = rrect(cx - 17, cy - 36, cx + 17, cy + 24, 17, 14)
    s.fill(body, ORANGE)
    s.fill([p for p in body if p[0] >= cx + 6] + [(cx + 6, cy + 20), (cx + 6, cy - 32)], DEEP)
    s.fill(rrect(cx - 17, cy + 1, cx + 17, cy + 7), INK)
    for v in (-24, -15, -6):
        s.stroke([(cx - 9, cy + v), (cx + 5, cy + v)], INK, 2)
    s.stroke(body, line or INK, closed=True)


def voice(s, heights, face, side, line, skip=1, step=15):
    for i, h in enumerate(heights):
        for sign in (-1, 1):
            t = sign * (skip + i) * step
            s.slab(t, -t, 0, 11, 11, h, 3, face, side, line)


@picture("peach")
def interview_screening(s):
    s.cy = 182
    waves = (22, 46, 78, 40, 96, 62, 30, 70, 44, 20, 52, 28, 60, 34, 16, 40, 24)
    order = sorted(range(len(waves)), reverse=True)
    for i in order:
        colour = (ORANGE, DEEP, INK) if i < 5 else s.quiet
        for sign in (-1, 1):
            t = sign * (3.1 + i) * 14.5
            s.slab(t, -t, 0, 11, 11, waves[i], 3, *colour)
    microphone(s, 0, 0)


@picture("peach")
def interview_technical(s):
    s.cy = 152
    face, side, line = s.quiet
    for i, x, y in row(54, 4, 88):
        s.slab(x, y, 0, 44, 44, 26 + 14 * (i % 3), 5, face, side, line)
        top = s.lay(x, y, 26 + 14 * (i % 3))
        s.on(top, [(-7, -9), (-16, 0), (-7, 9)], line, width=2.4)
        s.on(top, [(7, -9), (16, 0), (7, 9)], line, width=2.4)
    # A laptop with code on its screen
    s.slab(0, 24, 0, 132, 82, 6, 7, WHITE, STONE, shadow=True)
    keys = s.top(0, 24, 6)
    for r in range(3):
        for c in range(9):
            s.on(keys, rrect(-54 + c * 12.2, -24 + r * 12, -45 + c * 12.2, -15 + r * 12, 2), ORANGE if (r, c) == (1, 8) else "#CFC9BF", fill=True)
    s.on(keys, rrect(-18, 17, 18, 34, 3), "#E9E5DE", fill=True)
    screen = s.panel(0, -20, 6, rrect(-64, 0, 64, 84, 7), 4, INK, "#2B2724")
    for i, (a, b, colour) in enumerate(((-52, -20, ORANGE), (-42, 14, WHITE), (-42, 34, "#8C857B"), (-32, 4, WHITE), (-42, -12, "#8C857B"), (-52, -36, ORANGE))):
        s.on(screen, [(a, 70 - i * 11), (b, 70 - i * 11)], colour, width=3.2)
    s.on(screen, rrect(8, 12, 12, 24), ORANGE, fill=True)


@picture("peach")
def interview_written(s):
    s.cy = 146
    face, side, line = s.quiet
    for i, x, y in row(58, 4, 94):
        s.slab(x, y, 0, 48, 48, 10, 8, face, side, line)
        s.on(s.lay(x, y, 10), [(-12, 0), (12, 0)], line, width=2.6)
    s.slab(0, 26, 0, 150, 60, 9, 8, WHITE, STONE, shadow=True)
    for r in range(3):
        for c in range(9):
            hot = (r, c) in {(0, 6), (2, 4)}
            s.slab(-60 + c * 15, 10 + r * 16, 9, 12, 12, 4, 3, ORANGE if hot else WHITE, DEEP if hot else STONE, width=1.1)
    plane = s.bubble(-20, -30, 22, w=116, h=58, lines=())
    s.on(plane, [(-44, 42), (40, 42)], INK, width=3)
    s.on(plane, [(-44, 30), (22, 30)], "#CFC9BF", width=3)
    s.on(plane, [(-44, 16), (-20, 16)], ORANGE, width=3)
    s.on(plane, [(-13, 22), (-13, 10)], ORANGE, width=2.6)


@picture("peach")
def interview_reminder(s):
    s.cy = 178
    face, side, line = s.quiet
    for i, x, y in row(50, 5, 76):
        s.disc(x, y, 30, 30, face, side, t=8, line=line)
        dial = lambda u, v, x=x, y=y: s.at(x + u, y + 8, 30 + v)  # noqa: E731
        turn = math.radians(90 - i * 35)
        s.on(dial, [(0, 0), (16 * math.cos(turn), 16 * math.sin(turn))], line, width=2.6)
    s.shadow(rrect(-40, 6, 44, 30), blur=7)
    dial = s.disc(6, 14, 66, 62, INK, INK, t=16)
    s.on(dial, circle(0, 0, 53, 72), WHITE, fill=True)
    s.on(dial, [(0, 0), *arc(0, 0, 46, 0, 90, 24)], ORANGE, fill=True)
    for k in range(12):
        a = math.radians(k * 30)
        s.on(dial, [(43 * math.cos(a), 43 * math.sin(a)), (48 * math.cos(a), 48 * math.sin(a))], INK, width=2.4)
    s.on(dial, [(0, 34), (0, 0), (25, 0)], INK, width=4.6)
    s.on(dial, circle(0, 0, 4.4, 24), INK, fill=True)


@picture("orange")
def decision_selected(s):
    s.cy = 142
    face, side, line = s.quiet
    for depth in (-1, 0, 1):
        for i in range(-5, 6):
            if (depth, i) == (0, 0):
                continue
            x, y = i * 62 + depth * 92, -i * 62 + depth * 92
            s.sheet(x, y, w=54, d=70, quiet=True)
    s.shadow(rrect(-40, -50, 40, 50), blur=9, depth=0.42, shift=(10, 14))
    s.sheet(0, 0, z=52, w=80, d=100, shadow=False)
    face = s.disc(34, 30, 60, 23, INK, INK, t=7, line=INK)
    s.tick(face, 0, 0, 22, WHITE, 4.4)


@picture("paper")
def decision_letter(s):
    s.cy = 124
    for _, x, y in row(84, 3):
        s.envelope(x, y, quiet=True)
    s.envelope(0, 0, w=112, d=76, h=8)
    plane = s.panel(0, -8, 8, rrect(-42, 0, 42, 66, 6), 3, WHITE, STONE)
    s.on(plane, [(-30, 52), (-4, 52)], INK, width=2.8)
    for i, end in enumerate((30, 24, 30, 8)):
        s.on(plane, [(-30, 40 - i * 9), (end, 40 - i * 9)], "#CFC9BF", width=2.2)


@picture("paper")
def decision_on_hold(s):
    s.cy = 124
    for _, x, y in row(66, 4):
        s.sheet(x, y, quiet=True)
    s.sheet(0, 0, z=10, w=80, d=100, accent=INK)
    for t in (-13, 13):
        s.slab(16 + t, 16 - t, 13.5, 15, 15, 54, 4, ORANGE, DEEP, INK)


@picture("peach")
def tracking(s):
    s.cy = 146
    face, side, line = s.quiet
    spots = [(t, -t) for t in (-120, -40, 40, 120)]
    for a, b in zip([(-200, 200), *spots], [*spots, (200, -200)]):
        for k in range(9):
            t = (k + 0.5) / 9
            px, py = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
            c = s.at(px, py, 0)
            s.fill(circle(*c, 2.6, 20), INK if a[0] < -40 else line)
    for i, (x, y) in enumerate(spots):
        h = 12 + i * 12
        if i < 2:
            s.shadow(rrect(x - 27, y - 27, x + 27, y + 27, 8), blur=5)
        colours = [(INK, "#2B2724", INK), (ORANGE, DEEP, INK), (face, side, line), (face, side, line)][i]
        s.slab(x, y, 0, 55, 55, h, 10, *colours)
        top = s.lay(x, y, h)
        if i == 0:
            s.on(top, [(-14, 0), (-4, 11), (15, -11)], WHITE, width=4)
        elif i > 1:
            s.on(top, circle(0, 0, 13, 40), line, width=2.2, closed=True)
    # The pin on the stage you are at
    x, y = spots[1]
    cx, cy = s.at(x, y, 24)
    cy -= 56
    pin = [(cx, cy + 50), *[(cx + 25 * math.cos(math.radians(a)), cy + 25 * math.sin(math.radians(a))) for a in range(148, 393, 6)]]
    s.fill(pin, WHITE)
    s.stroke(pin, INK, closed=True)
    s.fill(circle(cx, cy, 10.5), ORANGE)
    s.stroke(circle(cx, cy, 10.5), INK, closed=True)


# --- The community --------------------------------------------------------------------------------------------------
def ring_of_people(s, r=72, n=8, mine=None, colour=ORANGE, shade=DEEP, gap=None, faces=(WHITE, STONE, None)):
    """People around a table. `mine` is painted in `colour`; `gap` is a free place."""
    for i in sorted(range(n), key=lambda i: math.sin(math.radians(i * 360 / n + 67.5))):
        a = math.radians(i * 360 / n + 22.5)
        x, y = r * math.cos(a), r * math.sin(a)
        if i == gap:
            s.on(s.top(x, y, 0), circle(0, 0, 14, 40), ORANGE, width=3.2, closed=True)
        elif i == mine:
            s.person(x, y, colour, shade, INK, size=1.15)
        else:
            s.person(x, y, *faces, size=1.15)


def crowd(s, near=172):
    for depth in (-26, 4, 34):
        for i in range(4):
            for sign in (-1, 1):
                across, down = sign * (near + i * 44 + (22 if depth == 4 else 0)), depth
                s.person(across / 1.732 + down, down - across / 1.732, *s.quiet, shadow=False)


@picture("orange")
def community_welcome(s):
    s.cy = 134
    crowd(s)
    s.slab(0, 0, 0, 74, 74, 14, 37, "#FFD9C9", "#F2B49B", INK, shadow=True)
    ring_of_people(s, mine=1, colour=INK, shade="#2B2724")
    a = math.radians(67.5)
    s.ball(72 * math.cos(a), 72 * math.sin(a), 39, 9.8, WHITE, INK)


@picture("peach")
def community_invitation(s):
    s.cy = 134
    crowd(s)
    s.slab(0, 0, 0, 74, 74, 14, 37, WHITE, STONE, shadow=True)
    ring_of_people(s, gap=1)
    s.bubble(4, 4, 52, w=62, h=36, face=ORANGE, side=DEEP, lines=(0.9, 0.5), ink=INK)


@picture("paper")
def community_left(s):
    s.cx, s.cy = W / 2 - 56, 126
    ring_of_people(s, r=62, faces=(s.quiet[0], s.quiet[1], s.quiet[2]))
    for k in range(5):
        s.on(s.lay((92 + k * 19) / 1.732 + 24, 24 - (92 + k * 19) / 1.732, 0), circle(0, 0, 2.6, 16), s.quiet[2], fill=True)
    s.person(196 / 1.732 + 24, 24 - 196 / 1.732, WHITE, STONE, INK, size=1.15)


@picture("paper")
def community_closed(s):
    s.cy = 160
    face, side, line = s.quiet
    for i, x, y in row(50, 5, 66):
        s.bubble(x, y, 14, w=62, h=40, face=face, side=side, line=line, ink=mix(face, line, 0.55), tail=-1)
    # A closed door
    s.shadow(rrect(-36, 0, 36, 16), blur=6)
    s.panel(0, 0, 0, rrect(-38, 0, 38, 106, 5), 10, WHITE, STONE)
    door = s.panel(0, 10, 0, rrect(-29, 0, 29, 97, 3), 3, INK, INK)
    s.on(door, circle(20, 45, 3.4, 24), ORANGE, fill=True)
    s.on(door, rrect(-15, 62, 15, 78, 3), WHITE, fill=True)
    s.on(door, [(-9, 70), (9, 70)], INK, width=2.4)


@picture("peach")
def community_post(s):
    s.cy = 164
    face, side, line = s.quiet
    for i, x, y in row(48, 5, 70):
        plane = s.panel(x, y, 0, rrect(-30, 0, 30, 74, 6), 5, face, side, line)
        s.on(plane, circle(-18, 60, 5.5, 24), mix(face, line, 0.6), fill=True)
        s.on(plane, rrect(-23, 26, 23, 48, 3), mix(face, line, 0.3), fill=True)
        s.on(plane, [(-22, 14), (18, 14)], line, width=2.2)
    s.shadow(rrect(-46, 6, 46, 20), blur=7)
    plane = s.panel(0, 8, 0, rrect(-48, 0, 48, 112, 8), 7, WHITE, STONE)
    s.on(plane, circle(-32, 94, 8.5, 32), ORANGE, fill=True)
    s.on(plane, [(-16, 98), (20, 98)], INK, width=3)
    s.on(plane, [(-16, 89), (4, 89)], "#CFC9BF", width=2.4)
    s.on(plane, rrect(-38, 38, 38, 78, 4), INK, fill=True)
    s.on(plane, circle(20, 66, 6, 32), WHITE, fill=True)
    s.on(plane, [(-38, 42), (-38, 52), (-22, 66), (-4, 50), (10, 58), (38, 44), (38, 42), (34, 38), (-34, 38)], ORANGE, fill=True)
    s.on(plane, [(-38, 26), (34, 26)], "#CFC9BF", width=2.6)
    s.on(plane, [(-38, 15), (12, 15)], "#CFC9BF", width=2.6)
    s.bubble(66, 42, 26, w=52, h=34, face=ORANGE, side=DEEP, lines=(0.9, 0.5), ink=INK)


# --- Billing and the system -----------------------------------------------------------------------------------------
def bank_card(s, x, y, z=0, quiet=False, face=INK, side="#2B2724", line=None, chip=ORANGE, w=104, d=66, shadow=True):
    strip = "#57514B"
    if quiet:
        face, side, line = s.quiet
        chip, strip = mix(face, line, 0.6), mix(face, line, 0.6)
    s.slab(x, y, z, w, d, 4, 7, face, side, line, shadow=shadow and not quiet)
    top = s.top(x, y, z + 4)
    s.on(top, rrect(-w * 0.40, -d * 0.16, -w * 0.22, d * 0.12, 3), chip, fill=True)
    for k in range(4):
        s.on(top, [(-w * 0.40 + k * w * 0.21, d * 0.32), (-w * 0.40 + k * w * 0.21 + w * 0.14, d * 0.32)], strip if quiet else WHITE, width=2.8)


@picture("paper")
def payment_failed(s):
    s.cy = 130
    for _, x, y in row(88, 3):
        bank_card(s, x, y, quiet=True)
    bank_card(s, 0, 0, z=8, w=128, d=82)
    s.warning(40, 16, 12, size=30)


@picture("paper")
def plan_ended(s):
    s.cy = 170
    face, side, line = s.quiet

    def calendar(x, y, w, h, colours, head, cell, last, t):
        plane = s.panel(x, y, 0, rrect(-w / 2, 0, w / 2, h, 7), t, *colours)
        s.on(plane, rrect(-w / 2 + 1, h * 0.76, w / 2 - 1, h - 1, 6), head, fill=True)
        for k in (-1, 1):
            s.on(plane, [(k * w * 0.24, h * 0.93), (k * w * 0.24, h * 1.05)], colours[2] or INK, width=3.6)
        for r in range(3):
            for c in range(5):
                u, v = -w * 0.40 + c * w * 0.172, h * 0.55 - r * h * 0.2
                s.on(plane, rrect(u, v, u + w * 0.11, v + h * 0.11, 2), last if (r, c) == (2, 4) else cell, fill=True)

    for i, x, y in row(50, 5, 78):
        calendar(x, y, 62, 66, (face, side, line), mix(face, line, 0.5), mix(face, line, 0.35), mix(face, line, 0.35), 6)
    s.shadow(rrect(-50, 6, 50, 24), blur=7)
    calendar(0, 8, 108, 108, (WHITE, STONE, INK), INK, "#DAD5CC", ORANGE, 12)


@picture("ink")
def system_alert(s):
    s.cy = 166

    def rack(x, y, face, side, line, lamp, warn=None):
        for k in range(4):
            s.slab(x, y, k * 24, 58, 58, 20, 4, face, side, line)
            for wall in ((lambda u, v: s.at(x + u, y + 29, k * 24 + v)),):  # noqa: B023
                s.on(wall, [(-20, 10), (4, 10)], mix(side, line or INK, 0.5), width=2.6)
                s.on(wall, circle(19, 10, 3, 24), warn if warn and k == 2 else lamp, fill=True)

    face, side, line = s.quiet
    for i, x, y in row(70, 4):
        rack(x, y, face, side, line, line)
    rack(0, 0, WHITE, STONE, INK, INK, ORANGE)
    s.warning(34, 40, 6, size=31, line=INK)


def draw(name):
    ground, paint = PICTURES[name]
    scene = Scene(ground)
    paint(scene)
    scene.save(name)
    return name


if __name__ == "__main__":
    names = sys.argv[1:] or list(PICTURES)
    with ProcessPoolExecutor(3) as pool:
        for done in pool.map(draw, names):
            print(f"{done}: {(OUT / f'{done}.png').stat().st_size / 1024:.0f} KB")
