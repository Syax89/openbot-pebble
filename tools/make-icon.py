# App icon: a watch that talks. The lower strap is the lightning tail of a speech balloon and the dial winks.
# The Pebble launcher shows icons without colour, so the small one is drawn by hand in black and white.
# Run: python3 tools/make-icon.py  (needs Pillow)
import os
from PIL import Image, ImageDraw

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# 25x25 launcher icon. X black, o white, . transparent
SMALL = """
........XXXXXXXXXX.......
........XXooooooXX.......
........XXooooooXX.......
........XXooooooXX.......
...XXXXXXXXXXXXXXXXXXXX..
..XXXXXXXXXXXXXXXXXXXXXX.
..XXooooooooooooooooooXX.
..XXooooooooooooooooooXX.
.XXoooXXooooooooXXoooXX..
.XXoooXXooooooXXXXoooXXX.
.XXoooXXooooXXXXoooooXXX.
.XXoooXXooooXXXXoooooXXX.
.XXoooXXooooooXXXXoooXXX.
.XXoooXXooooooooXXoooXX..
.XXooooooooooooooooooXX..
.XXooooooooooooooooooXX..
.XXXXXXXXXXXXXXXXXXXXXX..
.XXXXXXXXXXXXXXXXXXXX....
.....XXooooooXX..........
.....XXoooooXX...........
.....XXooooXXXX..........
.....XXXXooooXX..........
.......XXooXXX...........
.......XXoXX.............
.......XXXX..............
""".strip().split("\n")


def small():
    im = Image.new("RGBA", (25, 25))
    for y, row in enumerate(SMALL):
        assert len(row) == 25, (y, len(row))
        for x, c in enumerate(row):
            im.putpixel((x, y), {"X": (0, 0, 0, 255), "o": (255, 255, 255, 255), ".": (0, 0, 0, 0)}[c])
    return im


INK, LILAC, YELLOW, MINT, SKY, CORAL = "#000000", "#A9A6FF", "#FFE94F", "#62F2AE", "#8CF3FF", "#FFA3A8"
STRAP = [(41, 6), (69, 6), (64, 34), (35, 34)]
TAIL = [(29, 64), (58, 64), (54, 76), (64, 75), (31, 97), (37, 82), (25, 84)]
BODY = [(23, 29), (89, 23), (80, 68), (12, 71)]
CROWN = [(86, 38), (95, 37), (92, 52), (83, 53)]


def big(size, tile=True):
    k = size * 4 / 100
    im = Image.new("RGBA", (size * 4, size * 4), MINT if tile else (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    f = .80 if tile else .88  # room for the shadow

    def pts(p, dx=0, dy=0):
        return [((50 + (x + dx - 50) * f) * k, (50 + (y + dy - 50) * f) * k) for x, y in p]

    def edge(p, w, color, dx=0, dy=0):
        q = pts(p, dx, dy)
        d.polygon(q, fill=color)
        d.line(q + q[:2], fill=color, width=round(w * k * f), joint="curve")

    if tile:  # three slashes behind
        for x, w, c in ((-6, 30, SKY), (24, 5, INK), (66, 40, CORAL)):
            d.polygon([((x + 34) * k, 0), ((x + w + 34) * k, 0), ((x + w - 10) * k, 100 * k), ((x - 10) * k, 100 * k)], fill=c)
    parts = [(STRAP, YELLOW), (TAIL, YELLOW), (CROWN, YELLOW), (BODY, LILAC)]
    for p, _ in parts:
        edge(p, 7, INK, 4, 4)  # hard shadow
    for p, color in parts:
        edge(p, 7, INK)
        d.polygon(pts(p), fill=color)
    # Dial: one eye open, one winking.
    edge([(34, 40), (40, 39.5), (38, 58), (32, 58.4)], 3, INK)
    wink = [(72, 40), (55, 48.5), (68, 57)]
    d.line(pts(wink), fill=INK, width=round(6.5 * k * f), joint="curve")
    for x, y in pts(wink):
        r = 3.25 * k * f
        d.ellipse((x - r, y - r, x + r, y + r), fill=INK)
    return im.resize((size, size), Image.LANCZOS)


if __name__ == "__main__":
    small().save(os.path.join(root, "app/resources/images/menu-icon.png"))
    folder = os.path.join(root, "design-v5/icona")
    os.makedirs(folder, exist_ok=True)
    for size in (80, 144, 512):
        big(size).convert("RGB").save(os.path.join(folder, "icona-%d.png" % size))
    big(512, tile=False).save(os.path.join(folder, "icona-512-trasparente.png"))
