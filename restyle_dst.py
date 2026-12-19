from collections import deque
from pathlib import Path
import math
import random
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

ROOT = Path(__file__).parent
SRC = ROOT / 'production' / 'art' / 'original-backup'
GEN = ROOT / 'production' / 'art' / 'generated-sources'
OUT = ROOT / 'assets'


def s_curve_lut(shadow_cut=0.14, gamma=1.18, gain=0.88):
    lut = []
    for i in range(256):
        x = i / 255.0
        # Gentle S-curve pushing shadows deeper and keeping midtones readable
        x = x ** gamma
        s = x * x * (3.0 - 2.0 * x)
        v = (0.45 * x + 0.55 * s) * gain - shadow_cut * (1.0 - x) * 0.35
        lut.append(max(0, min(255, int(round(v * 255)))))
    return lut


def tile_image(tile, w, h):
    out = Image.new(tile.mode, (w, h))
    tw, th = tile.size
    for y in range(0, h, th):
        for x in range(0, w, tw):
            out.paste(tile, (x, y))
    return out


def make_paper_grain(size=320, strength=22, seed=42):
    rng = random.Random(seed)
    base = Image.new('L', (size, size), 244)
    px = base.load()
    for y in range(size):
        for x in range(size):
            px[x, y] = max(210, min(255, 244 + rng.randint(-strength, strength // 2)))
    # Soft mottling
    mottle = Image.new('L', (size // 4, size // 4), 240)
    mpx = mottle.load()
    for y in range(size // 4):
        for x in range(size // 4):
            mpx[x, y] = max(210, min(255, 242 + rng.randint(-20, 14)))
    mottle = mottle.resize((size, size), Image.Resampling.BICUBIC)
    grain = ImageChops.multiply(base, mottle)
    # Fine vintage paper fibers
    draw = ImageDraw.Draw(grain)
    for _ in range(260):
        x0 = rng.randrange(size)
        y0 = rng.randrange(size)
        ang = rng.uniform(0, math.pi * 2)
        ln = rng.uniform(6, 22)
        c = rng.randint(205, 232)
        draw.line((x0, y0, x0 + math.cos(ang) * ln, y0 + math.sin(ang) * ln), fill=c, width=1)
    r = grain.point(lambda v: min(255, int(v * 1.01)))
    g = grain.point(lambda v: min(255, int(v * 0.99)))
    b = grain.point(lambda v: min(255, int(v * 0.94)))
    return Image.merge('RGB', (r, g, b))


def make_crosshatch(size=256, spacing=9, double=False, seed=99):
    rng = random.Random(seed)
    img = Image.new('L', (size, size), 255)
    draw = ImageDraw.Draw(img)
    for offset in range(-size, size * 2, spacing):
        # Broken organic pen strokes at ~45 deg
        pos = 0
        while pos < size:
            seg = rng.randint(14, 38)
            gap = rng.randint(4, 12)
            x1 = offset + pos
            y1 = pos + rng.randint(-1, 1)
            x2 = offset + pos + seg
            y2 = pos + seg + rng.randint(-1, 1)
            draw.line((x1, y1, x2, y2), fill=rng.randint(120, 165), width=1)
            pos += seg + gap
    if double:
        for offset in range(-size, size * 2, spacing + 2):
            pos = 0
            while pos < size:
                seg = rng.randint(12, 32)
                gap = rng.randint(6, 15)
                x1 = offset - pos
                y1 = pos + rng.randint(-1, 1)
                x2 = offset - pos - seg
                y2 = pos + seg + rng.randint(-1, 1)
                draw.line((x1, y1, x2, y2), fill=rng.randint(105, 150), width=1)
                pos += seg + gap
    return img


def ink_edge_overlay(rgb_im, threshold=28, strength=0.68):
    lum = rgb_im.convert('L')
    edges = lum.filter(ImageFilter.FIND_EDGES)
    # Sketchy double-pass ink feel via 1px offset
    shifted = ImageChops.offset(edges, 1, 1)
    combined = ImageChops.lighter(edges, shifted.point(lambda v: int(v * 0.45)))
    # Convert strong edges into dark charcoal multiplier
    mask = combined.point(lambda v: 255 if v < threshold else max(35, 255 - int((v - threshold) * strength * 2.2)))
    ink = Image.merge('RGB', (
        mask.point(lambda v: max(22, int(v * 0.99))),
        mask.point(lambda v: max(18, int(v * 0.96))),
        mask.point(lambda v: max(15, int(v * 0.92))),
    ))
    return ImageChops.multiply(rgb_im, ink)


def apply_shadow_crosshatch(rgb_im, hatch1, hatch2):
    w, h = rgb_im.size
    lum = rgb_im.convert('L')
    h1_full = tile_image(hatch1, w, h)
    h2_full = tile_image(hatch2, w, h)
    m1 = lum.point(lambda v: 210 if v < 118 else (int((145 - v) * 4) if v < 145 else 0)).filter(ImageFilter.GaussianBlur(1))
    m2 = lum.point(lambda v: 225 if v < 74 else 0).filter(ImageFilter.GaussianBlur(1))
    hatched1 = ImageChops.multiply(rgb_im, h1_full.convert('RGB'))
    out = Image.composite(hatched1, rgb_im, m1)
    hatched2 = ImageChops.multiply(out, h2_full.convert('RGB'))
    out = Image.composite(hatched2, out, m2)
    return out


def restyle_forest(paper_tile, hatch1, hatch2):
    im = Image.open(SRC / 'forest.webp').convert('RGB')
    w, h = im.size

    # Push bright lime greens toward moody autumnal olive/ochre and slate water
    hsv = im.convert('HSV')
    ch_h, ch_s, ch_v = hsv.split()
    # Shift lime-green hues (45..100) slightly warmer toward muted olive-ochre
    h_lut = []
    for i in range(256):
        if 42 <= i <= 95:
            h_lut.append(max(24, int(i - (i - 36) * 0.36)))
        else:
            h_lut.append(i)
    ch_h = ch_h.point(h_lut)
    # Desaturate substantially (~58% cut) for muted DST gothic look
    ch_s = ch_s.point(lambda v: int(v * 0.42))
    # Slightly darken brightness
    ch_v = ch_v.point(lambda v: max(12, int(v * 0.86)))
    im = Image.merge('HSV', (ch_h, ch_s, ch_v)).convert('RGB')

    # S-curve contrast and vintage sepia-slate tint
    lut = s_curve_lut(shadow_cut=0.14, gamma=1.18, gain=0.86)
    im = im.point(lut * 3)

    # Four-quadrant biome color grading
    tiny = Image.new('RGB', (4, 4))
    tpx = tiny.load()
    nw = (218, 204, 174)  # Trại Tàn Tro: warm earthy sepia-olive
    ne = (182, 194, 194)  # Rừng Sương Xám: cold misty slate
    sw = (170, 192, 184)  # Đầm Suối Đen: murky peat-teal
    se = (190, 178, 192)  # Phế Tích Cổ Đen: dusky gothic plum
    for yy in range(4):
        for xx in range(4):
            tpx[xx, yy] = (nw if yy < 2 else sw) if xx < 2 else (ne if yy < 2 else se)
    biome_grade = tiny.resize((w, h), Image.Resampling.BICUBIC)
    im = ImageChops.multiply(im, biome_grade)

    # Crosshatch shadows, reinforce sketchy ink outlines, apply paper grain
    im = apply_shadow_crosshatch(im, hatch1, hatch2)
    im = ink_edge_overlay(im, threshold=26, strength=0.72)
    grain = tile_image(paper_tile, w, h)
    im = ImageChops.multiply(im, grain)

    # Subtle outer border vignette
    vig_small = Image.new('L', (120, 120), 255)
    vpx = vig_small.load()
    for y in range(120):
        for x in range(120):
            dx = (x - 59.5) / 59.5
            dy = (y - 59.5) / 59.5
            dist = math.hypot(dx, dy)
            vpx[x, y] = max(145, min(255, int(255 - max(0.0, dist - 0.55) * 145)))
    vig = vig_small.resize((w, h), Image.Resampling.BICUBIC).convert('RGB')
    im = ImageChops.multiply(im, vig)

    im.save(OUT / 'forest.webp', quality=90)
    print('Restyled forest.webp', im.size)


def restyle_building(path, paper_tile, hatch1, hatch2):
    orig = Image.open(path).convert('RGBA')
    r, g, b, alpha = orig.split()
    rgb = Image.merge('RGB', (r, g, b))

    # Preserve warm fire/lantern glow pixels
    px = rgb.load()
    ember_mask = Image.new('L', rgb.size, 0)
    em_px = ember_mask.load()
    w, h = rgb.size
    for y in range(h):
        for x in range(w):
            rv, gv, bv = px[x, y]
            if rv > 205 and gv > 110 and (rv - bv) > 85:
                em_px[x, y] = min(255, int((rv - bv) * 1.4))
    ember_mask = ember_mask.filter(ImageFilter.GaussianBlur(2))

    # Desaturate and weather timber/stone/roofs
    muted = ImageEnhance.Color(rgb).enhance(0.48)
    lut = s_curve_lut(shadow_cut=0.10, gamma=1.14, gain=0.88)
    muted = muted.point(lut * 3)
    muted = ImageChops.multiply(muted, Image.new('RGB', rgb.size, (226, 212, 188)))
    muted = apply_shadow_crosshatch(muted, hatch1, hatch2)
    muted = ink_edge_overlay(muted, threshold=30, strength=0.62)
    grain = tile_image(paper_tile, w, h)
    muted = ImageChops.multiply(muted, grain)

    # Restore glowing hearth & lantern warmth
    warm_orig = ImageEnhance.Color(rgb).enhance(1.08)
    final_rgb = Image.composite(warm_orig, muted, ember_mask)
    rr, gg, bb = final_rgb.split()
    out = Image.merge('RGBA', (rr, gg, bb, alpha))
    out.save(OUT / path.name, lossless=True)


def restyle_character(path, paper_tile):
    orig = Image.open(path).convert('RGBA')
    r, g, b, alpha = orig.split()
    rgb = Image.merge('RGB', (r, g, b))
    w, h = rgb.size

    # Moderate desaturation + vintage parchment tone so chibi outlines stay readable over dark terrain
    muted = ImageEnhance.Color(rgb).enhance(0.62)
    muted = ImageEnhance.Contrast(muted).enhance(1.12)
    muted = ImageEnhance.Brightness(muted).enhance(0.93)
    muted = ImageChops.multiply(muted, Image.new('RGB', (w, h), (236, 226, 206)))
    grain = tile_image(paper_tile, w, h)
    muted = ImageChops.multiply(muted, grain)

    rr, gg, bb = muted.split()
    out = Image.merge('RGBA', (rr, gg, bb, alpha))
    out.save(OUT / path.name, lossless=True)


def restyle_icons(paper_tile):
    orig = Image.open(SRC / 'ui-icons.webp').convert('RGBA')
    r, g, b, alpha = orig.split()
    rgb = Image.merge('RGB', (r, g, b))
    w, h = rgb.size

    muted = ImageEnhance.Color(rgb).enhance(0.62)
    muted = ImageEnhance.Contrast(muted).enhance(1.14)
    muted = ImageEnhance.Brightness(muted).enhance(0.87)
    muted = ImageChops.multiply(muted, Image.new('RGB', (w, h), (224, 208, 184)))
    muted = ink_edge_overlay(muted, threshold=34, strength=0.45)
    grain = tile_image(paper_tile, w, h)
    muted = ImageChops.multiply(muted, grain)

    rr, gg, bb = muted.split()
    out = Image.merge('RGBA', (rr, gg, bb, alpha))
    out.save(OUT / 'ui-icons.webp', lossless=True)
    print('Restyled ui-icons.webp', out.size)


def extract_white_bg_prop(src_path, out_path, target_width, interior_cut_y_ratio=1.0):
    im = Image.open(src_path).convert('RGBA')
    w, h = im.size
    px = im.load()

    def is_bg_white(x, y):
        r, g, b, _ = px[x, y]
        return min(r, g, b) >= 232 and (max(r, g, b) - min(r, g, b)) <= 24

    visited = bytearray(w * h)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg_white(x, y):
                visited[y * w + x] = 1
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if not visited[idx] and is_bg_white(x, y):
                visited[idx] = 1
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx] and is_bg_white(nx, ny):
                    visited[idx] = 1
                    q.append((nx, ny))

    # Clear exterior pixels and enclosed neutral-white gaps (e.g. between timber braces)
    for y in range(h):
        for x in range(w):
            r, g, b, _ = px[x, y]
            sat_diff = max(r, g, b) - min(r, g, b)
            lum = (r + g + b) / 3.0
            if visited[y * w + x]:
                px[x, y] = (r, g, b, 0)
            elif y >= h * interior_cut_y_ratio and min(r, g, b) >= 242 and sat_diff <= 14:
                px[x, y] = (r, g, b, 0)
            elif min(r, g, b) >= 247 and sat_diff <= 8:
                px[x, y] = (r, g, b, 0)
            else:
                # Feather border pixels adjacent to transparent exterior
                adj_bg = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and visited[ny * w + nx]:
                        adj_bg = True
                        break
                if adj_bg and lum > 175 and sat_diff < 28:
                    alpha_v = max(0, min(255, int((248 - lum) * 3.4)))
                    px[x, y] = (r, g, b, alpha_v)

    bbox = im.getbbox()
    if bbox:
        pad = 6
        im = im.crop((
            max(0, bbox[0] - pad),
            max(0, bbox[1] - pad),
            min(w, bbox[2] + pad),
            min(h, bbox[3] + pad),
        ))
    tw = target_width
    th = max(1, int(round(im.height * tw / im.width)))
    im = im.resize((tw, th), Image.Resampling.LANCZOS)
    im.save(out_path, lossless=True)
    print('Extracted prop', out_path.name, im.size)


def restyle_dungeon_room(paper_tile):
    im = Image.open(GEN / 'dst_dungeon_room.jpg').convert('RGB').resize((900, 650), Image.Resampling.LANCZOS)
    im = ImageEnhance.Brightness(im).enhance(0.94)
    im = ImageEnhance.Contrast(im).enhance(1.06)
    grain = tile_image(paper_tile, 900, 650)
    im = ImageChops.multiply(im, grain)
    im.save(OUT / 'dungeon-room.webp', quality=90)
    print('Saved restyled dungeon-room.webp', im.size)


def main():
    paper_tile = make_paper_grain()
    hatch1 = make_crosshatch(256, spacing=9, double=False, seed=99)
    hatch2 = make_crosshatch(256, spacing=8, double=True, seed=123)

    restyle_forest(paper_tile, hatch1, hatch2)
    restyle_dungeon_room(paper_tile)
    restyle_icons(paper_tile)

    for bpath in sorted(SRC.glob('building-*.webp')):
        restyle_building(bpath, paper_tile, hatch1, hatch2)
    print('Restyled 6 buildings')

    skip_prefixes = ('building-', 'forest', 'home-map', 'dungeon-room', 'ui-icons')
    char_count = 0
    for cpath in sorted(SRC.glob('*.webp')):
        if any(cpath.name.startswith(p) for p in skip_prefixes):
            continue
        restyle_character(cpath, paper_tile)
        char_count += 1
    print(f'Restyled {char_count} character sprite sheets')

    extract_white_bg_prop(GEN / 'dst_campfire.jpg', OUT / 'campfire.webp', 240, interior_cut_y_ratio=0.10)
    extract_white_bg_prop(GEN / 'dst_outpost.jpg', OUT / 'outpost.webp', 240, interior_cut_y_ratio=0.52)


if __name__ == '__main__':
    main()
