# The Bots, in five styles. One source for every place that shows them:
#   watch/src/c/figures.h   drawn by scene.c
#   phone/src/figures.js    drawn by the settings page
# Run: python3 tools/make-figures.py
#
# A figure is a list of facets: (colour, kind, points). Points are hundredths of the Bot's radius, x right, y down.
# The first facet is the whole outline: it also casts the shadow.
import importlib.util, json, math, os

PASTEL, MID, DARK, BLACK, WHITE = range(5)
STILL, LOOK, SATELLITE = range(3)   # LOOK follows the eye; SATELLITE is one point: angle (120 = a full turn), radius


def poly(colour, *pts):
    return (colour, STILL, [(round(x * 100), round(y * 100)) for x, y in pts])


def disc(colour, x, y, r, kind=STILL, n=16):
    return (colour, kind, [(round((x + r * math.sin(2 * math.pi * i / n)) * 100), round((y - r * math.cos(2 * math.pi * i / n)) * 100)) for i in range(n)])


def arc(x, y, r, a, b, n=6):
    """Points along an arc; degrees clockwise from the right."""
    return [(x + r * math.cos(math.radians(a + (b - a) * i / n)), y + r * math.sin(math.radians(a + (b - a) * i / n))) for i in range(n + 1)]


def mirror(pts):
    return [(-x, y) for x, y in pts]


def animals():
    fox = [(-.95, -.95), (-.35, -.45), (.35, -.45), (.95, -.95), (.85, .1), (0, 1), (-.85, .1)]
    owl = [(-.8, -.95), (-.3, -.62), (.3, -.62), (.8, -.95), (.85, .45), (0, 1), (-.85, .45)]
    rabbit = [(-.62, -1.05), (-.22, -.95), (-.1, -.3), (.1, -.3), (.22, -.95), (.62, -1.05), (.62, -.1), (.8, .4), (.3, .95), (-.3, .95), (-.8, .4), (-.62, -.1)]
    whale = [(-1, -.1), (-.55, -.62), (.2, -.55), (.6, .02), (.62, -.5), (1.05, -.95), (1.02, .3), (.4, .78), (-.55, .7)]
    ear, cheek, eye = [(-.95, -.95), (-.35, -.45), (-.8, -.1)], [(-.85, .1), (0, 1), (-.15, .25)], [(-.55, -.02), (-.2, .16), (-.42, .2)]
    out = [[poly(PASTEL, *fox), poly(DARK, *ear), poly(MID, *mirror(ear)), poly(WHITE, *cheek), poly(WHITE, *mirror(cheek)),
            poly(BLACK, (-.22, .62), (.22, .62), (0, 1)), poly(BLACK, *eye), poly(BLACK, *mirror(eye))]]
    ring, pupil = [(-.72, -.2), (-.4, -.52), (-.06, -.2), (-.4, .12)], [(-.52, -.2), (-.37, -.36), (-.2, -.2), (-.37, -.04)]
    out.append([poly(PASTEL, *owl), poly(MID, (-.85, .45), (0, 1), (0, .3), (-.82, -.1)), poly(DARK, (.85, .45), (0, 1), (0, .3), (.82, -.1)),
                poly(WHITE, *ring), poly(WHITE, *mirror(ring)), poly(BLACK, *pupil), poly(BLACK, *mirror(pupil)),
                poly(BLACK, (-.14, .08), (.14, .08), (0, .42))])
    ear, eye = [(-.62, -1.05), (-.22, -.95), (-.1, -.3), (-.4, -.2)], [(-.5, .12), (-.2, .2), (-.42, .36)]
    out.append([poly(PASTEL, *rabbit), poly(MID, *ear), poly(DARK, *mirror(ear)), poly(WHITE, (-.3, .95), (.3, .95), (0, .5)),
                poly(BLACK, *eye), poly(BLACK, *mirror(eye)), poly(BLACK, (-.12, .42), (.12, .42), (0, .58))])
    out.append([poly(PASTEL, *whale), poly(MID, (-.8, .22), (-.05, .2), (.4, .78), (-.55, .7)), poly(MID, (.62, -.5), (1.05, -.95), (1.02, .3)),
                poly(DARK, (.2, -.55), (.6, .02), (1.02, .3), (.4, .78), (-.05, .2)), poly(BLACK, (-.62, -.22), (-.38, -.3), (-.4, -.02)),
                poly(BLACK, (-1, -.1), (-.72, -.42), (-.8, .02))])
    return out


def tiles():   # the letter itself is drawn from GLYPHS
    return [[poly(PASTEL, *t)] for t in (
        [(-.9, -.8), (.95, -.95), (.85, .8), (-.95, .95)], [(-.95, -.95), (.85, -.8), (.95, .85), (-.8, .95)],
        [(-.85, -.9), (.95, -.8), (.8, .95), (-.95, .8)], [(-.95, -.75), (.9, -.95), (.95, .75), (-.85, .95)])]


def cyclopes():
    bodies = [[(-.7, -.9), (.85, -.7), (.7, .85), (-.9, .75)], [(0, -1.05), (1, .8), (-1, .8)],
              [(-.45, -.95), (.45, -.95), (.95, -.3), (.75, .85), (-.75, .85), (-.95, -.3)], [(-1, -.75), (1, -.75), (.6, .85), (-.6, .85)]]
    out = []
    for body, (y, r) in zip(bodies, ((0, .58), (.22, .48), (-.02, .58), (-.1, .56))):
        lid = arc(0, y, r * .84, 200, 340, 8) + [(0, y - .04)]
        brow = [(-r * .84, y - r * .36), (0, y - .1), (r * .84, y - r * .36), (r * .9, y - r * .2), (0, y + .05), (-r * .9, y - r * .2)]
        out.append([poly(PASTEL, *body), disc(BLACK, 0, y, r), disc(WHITE, 0, y, r * .82), disc(DARK, r * .16, y + r * .2, r * .42, LOOK, 12),
                    disc(BLACK, r * .2, y + r * .22, r * .24, LOOK, 8), poly(MID, *lid), poly(BLACK, *brow)])
    return out


def seals():
    square = [(-.8, -.8), (.8, -.8), (.8, .8), (-.8, .8)]
    hexagon = [(-.5, -.85), (.5, -.85), (1, 0), (.5, .85), (-.5, .85), (-1, 0)]
    corner = lambda c, x, y, a: poly(c, (x, y), *arc(x, y, .8, a, a + 90))
    return [
        [poly(PASTEL, *square), corner(BLACK, -.8, -.8, 0), corner(BLACK, .8, .8, 180), corner(MID, .8, -.8, 90), corner(WHITE, -.8, .8, 270)],
        [poly(PASTEL, (0, -1), (.95, .75), (-.95, .75)), poly(BLACK, (0, -.1), (.475, .75), (-.475, .75)), poly(MID, (0, -1), (.475, -.12), (0, -.12))],
        [disc(PASTEL, 0, 0, .92, n=24), poly(BLACK, *arc(0, 0, .92, 90, 270, 12)), poly(MID, *arc(0, 0, .58, -90, 90, 8)),
         poly(WHITE, *arc(0, 0, .58, 90, 270, 8)), disc(PASTEL, 0, 0, .24, n=12)],
        [poly(PASTEL, *hexagon), poly(MID, (-.5, -.85), (0, -.85), (-.5, 0), (0, .85), (-.5, .85), (-1, 0)),
         poly(BLACK, (.25, -.85), (.5, -.85), (1, 0), (.5, .85), (.25, .85), (.72, 0))]]


ORBIT = dict(rx=102, ry=36, tilt=-22)


def orbits():
    def band(a, b):
        t = math.radians(ORBIT["tilt"])
        def at(deg, grow):
            x, y = (ORBIT["rx"] + grow) / 100 * math.cos(math.radians(deg)), (ORBIT["ry"] + grow) / 100 * math.sin(math.radians(deg))
            return x * math.cos(t) - y * math.sin(t), x * math.sin(t) + y * math.cos(t)
        n = 10
        return [at(a + (b - a) * i / n, 6) for i in range(n + 1)] + [at(b + (a - b) * i / n, -6) for i in range(n + 1)]
    back, front = poly(BLACK, *band(180, 360)), poly(BLACK, *band(0, 180))
    cores = [
        [disc(PASTEL, 0, 0, .58), poly(MID, *arc(0, 0, .58, -10, 170, 8))],
        [poly(PASTEL, (0, -.74), (.68, .44), (-.68, .44)), poly(MID, (0, -.74), (.68, .44), (0, .44))],
        [poly(PASTEL, (-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)), poly(MID, (.5, -.5), (.5, .5), (-.5, .5))],
        [poly(PASTEL, (-.34, -.6), (.34, -.6), (.68, 0), (.34, .6), (-.34, .6), (-.68, 0)), poly(MID, (.34, -.6), (.68, 0), (.34, .6), (-.34, .6))]]
    out = []
    for i, core in enumerate(cores):
        moons = [(WHITE, SATELLITE, [(k * 120 // (i + 1) + 12, 20)]) for k in range(i + 1)]
        out.append([core[0], back] + core + [front] + moons)
    return out


# Capital letters and figures as strokes on a grid 0-4 by 0-6. Drawn for Wink, so they turn and grow like the rest.
GLYPHS = {
    "A": "062046 1434", "B": "0006 003041423303 3344453606", "C": "4130100105163645", "D": "0006 003041453606", "E": "40000646 0333",
    "F": "400006 0333", "G": "41301001051636454323", "H": "0006 4046 0343", "I": "2026 1030 1636", "J": "404536160504",
    "K": "0006 4003 0346", "L": "000646", "M": "0600234046", "N": "06004640", "O": "103041453616050110", "P": "06003041423303",
    "Q": "103041453616050110 2446", "R": "06003041423303 2346", "S": "413010010213334445361605", "T": "0040 2026", "U": "000516364540",
    "V": "002640", "W": "0016233640", "X": "0046 4006", "Y": "002340 2326", "Z": "00400646",
    "0": "103041453616050110 1432", "1": "112026 1636", "2": "01103041420646", "3": "011030414233 13334445361605", "4": "300444 3036",
    "5": "400003334445361605", "6": "413010010516364544331304", "7": "004016", "8": "103041423313020110 1304051636454433", "9": "051636454130100102133342",
}
STYLES = [("ORIGAMI", animals()), ("LETTERS", tiles()), ("CYCLOPS", cyclopes()), ("SEALS", seals()), ("ORBITS", orbits())]

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
spec = importlib.util.spec_from_file_location("shapes", os.path.join(root, "tools/make-shapes.py"))
shapes = importlib.util.module_from_spec(spec)
spec.loader.exec_module(shapes)
FOLDS = ["SQUARE", "TRI_UP", "TRI_DOWN", "CIRCLE"]   # what a Bot can turn into


def fold(shape, x, y):
    """The matching place in another shape: same direction, same share of the way to the edge."""
    radii = dict(shapes.shapes)[shape]
    turn, share = math.atan2(x, -y) % (2 * math.pi), min(1, math.hypot(x, y) / 100)
    at = turn / (2 * math.pi) * len(radii)
    i = int(at)
    r = radii[i % len(radii)] * (1 - at + i) + radii[(i + 1) % len(radii)] * (at - i)
    return [round(math.sin(turn) * r * share * 100), round(-math.cos(turn) * r * share * 100)]


flat, starts, folded = [], [], {name: [] for name in FOLDS}
for _, figures in STYLES:
    for figure in figures:
        starts.append(len(flat))
        for colour, kind, pts in figure:
            flat += [colour, kind, len(pts)] + [v for p in pts for v in p]
            for name in FOLDS:
                folded[name] += [0, 0, 0] + [v for p in pts for v in fold(name, *p)]
        flat += [0, 0, 0]
        for name in FOLDS:
            folded[name] += [0, 0, 0]
assert all(-128 <= v <= 127 for v in sum(folded.values(), flat))
order = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
with open(os.path.join(root, "watch/src/c/figures.h"), "w") as f:
    f.write("// Generated by tools/make-figures.py. Do not edit.\n#pragma once\n#include <stdint.h>\n\n")
    f.write("enum { %s, STYLE_COUNT };\n" % ", ".join("STYLE_" + n for n, _ in STYLES))
    f.write("enum { FACET_PASTEL, FACET_MID, FACET_DARK, FACET_BLACK, FACET_WHITE };\nenum { FACET_STILL, FACET_LOOK, FACET_SATELLITE };\n")
    f.write("#define FACET_MAX %d\n#define ORBIT_RX %d\n#define ORBIT_RY %d\n#define ORBIT_TILT %d\n\n" % (
        max(len(p) for _, fs in STYLES for fg in fs for _, _, p in fg), ORBIT["rx"], ORBIT["ry"], ORBIT["tilt"]))
    f.write("// colour, kind, number of points, then x, y in hundredths of the radius; no points ends the figure.\nstatic const int8_t FACETS[] = {\n")
    for i in range(0, len(flat), 32):
        f.write("  " + ", ".join(map(str, flat[i:i + 32])) + ",\n")
    f.write("};\n// The same points once the Bot has folded into another shape. Worked out here: too slow for the watch.\n")
    f.write("enum { %s, FOLD_COUNT };\nstatic const int8_t FOLDED[FOLD_COUNT][%d] = {\n" % (", ".join("FOLD_" + n for n in FOLDS), len(flat)))
    for name in FOLDS:
        f.write("  {\n")
        for i in range(0, len(flat), 32):
            f.write("    " + ", ".join(map(str, folded[name][i:i + 32])) + ",\n")
        f.write("  },\n")
    f.write("};\nstatic const uint16_t FIGURES[STYLE_COUNT][4] = {\n")
    for i in range(len(STYLES)):
        f.write("  {%s},\n" % ", ".join(map(str, starts[i * 4:i * 4 + 4])))
    f.write("};\n// A-Z, 0-9: strokes on a grid 0-4 by 0-6.\nstatic const char *const GLYPHS[36] = {\n")
    for i in range(0, 36, 4):
        f.write("  " + ", ".join('"%s"' % GLYPHS[c] for c in order[i:i + 4]) + ",\n")
    f.write("};\n")
with open(os.path.join(root, "phone/src/figures.js"), "w") as f:
    f.write("/* Generated by tools/make-figures.py. Do not edit. [style][Bot][facet] = [colour, kind, x, y, x, y...] */\nmodule.exports = {\n")
    f.write("  styles: %s,\n" % json.dumps([[[[c, k] + [v for p in pts for v in p] for c, k, pts in fg] for fg in fs] for _, fs in STYLES], separators=(",", ":")))
    f.write("  orbit: %s,\n  glyphs: %s\n};\n" % (json.dumps(ORBIT, separators=(",", ":")), json.dumps(GLYPHS, separators=(",", ":"))))
print(len(flat), "bytes of facets,", max(len(p) for _, fs in STYLES for fg in fs for _, _, p in fg), "points at most")
