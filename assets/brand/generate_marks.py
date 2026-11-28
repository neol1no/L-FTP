"""Writes the L-FTP block mark as SVG.

The mark is an L-shaped solid seen in isometric view: a tall stem and a foot.
Run `python assets/brand/generate_marks.py` to rewrite the SVG files next to
this script. Icons and PNGs are rendered from these files.
"""

import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))

TOP = "#ffffff"
LEFT = "#e6e6ec"
RIGHT = "#b3b3bf"
TILE = "#111113"

COS = math.cos(math.radians(30))


def project(x, y, z):
    """Isometric projection: x runs right and down, y runs left and down, z up."""
    return (COS * (x - y), 0.5 * (x + y) - z)


def polygon(points, fill, scale, origin, stroke=None):
    coords = []
    for x, y, z in points:
        px, py = project(x, y, z)
        coords.append(f"{origin[0] + px * scale:.2f},{origin[1] + py * scale:.2f}")
    if stroke:
        # A gap in the tile color separates the faces, as in the icon artwork.
        outline = f' stroke="{stroke}" stroke-width="{scale * 0.17:.2f}" stroke-linejoin="round" paint-order="stroke"'
    else:
        # A hairline in the face color closes the seams that anti-aliasing leaves between faces.
        outline = f' stroke="{fill}" stroke-width="{max(scale * 0.012, 0.5):.2f}" stroke-linejoin="round"'
    return f'<polygon points="{" ".join(coords)}" fill="{fill}"{outline}/>'


def mark(stem=5.0, foot=3.0, thickness=1.0, foot_height=1.0, scale=85.0, center=(512, 512), stroke=None):
    """The three visible kinds of face, drawn back to front."""
    t = thickness
    f = 1.0 + foot  # x where the foot ends
    h = stem
    fh = foot_height
    faces = [
        # top of the foot
        ([(1, 0, fh), (f, 0, fh), (f, t, fh), (1, t, fh)], TOP),
        # right side of the stem, above the foot
        ([(1, 0, fh), (1, t, fh), (1, t, h), (1, 0, h)], RIGHT),
        # top of the stem
        ([(0, 0, h), (1, 0, h), (1, t, h), (0, t, h)], TOP),
        # the large L-shaped front face
        (
            [(0, t, 0), (f, t, 0), (f, t, fh), (1, t, fh), (1, t, h), (0, t, h)],
            LEFT,
        ),
        # right end of the foot
        ([(f, 0, 0), (f, t, 0), (f, t, fh), (f, 0, fh)], RIGHT),
    ]
    xs = []
    ys = []
    for points, _ in faces:
        for p in points:
            px, py = project(*p)
            xs.append(px)
            ys.append(py)
    middle = ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2)
    origin = (center[0] - middle[0] * scale, center[1] - middle[1] * scale)
    return "\n  ".join(polygon(points, fill, scale, origin, stroke) for points, fill in faces)


def write(name, body, size=1024, background=None, radius=0.2237):
    tile = ""
    if background:
        tile = f'<rect width="{size}" height="{size}" rx="{size * radius:.1f}" fill="{background}"/>\n  '
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" width="{size}" height="{size}" role="img" aria-label="L-FTP">\n'
        f"  {tile}{body}\n</svg>\n"
    )
    with open(os.path.join(HERE, name), "w", encoding="utf-8", newline="\n") as handle:
        handle.write(svg)


if __name__ == "__main__":
    # The mark alone, for places that supply their own background.
    write("lftp-mark.svg", mark(scale=105.0))
    # The application icon: the mark on a dark rounded tile.
    write("lftp-icon.svg", mark(scale=84.0, stroke=TILE), background=TILE)
    # A heavier cut for 16 and 32 pixels, where thin faces turn to mush.
    write(
        "lftp-icon-small.svg",
        mark(stem=4.0, foot=2.4, thickness=1.35, foot_height=1.35, scale=118.0),
        background=TILE,
        radius=0.2,
    )
