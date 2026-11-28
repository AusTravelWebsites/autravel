#!/usr/bin/env python3
"""Per-site brand assets for the 8 AU travel tenants (1 Nov 2026).

Until now every travel site used the BugBitten mascot logo (public/brand/logo.webp) as its favicon, apple-touch
icon, og:image, manifest icon and JSON-LD Organization.logo, and app/icon.svg was a "b". Each site should carry its
own name. This writes, per tenant code, into public/brand/<code>/:
  icon-512.png, icon-192.png, apple-touch-icon.png (180), favicon-32.png   abbreviation on the teal brand square
  og.png (1200x630)                                                        share card in the Perth Tourism style
and public/favicon.ico (a neutral teal compass, served for every host; the per-site icons are declared in <head>).
Needs ImageMagick + the C059 / Nimbus Sans fonts (urw-base35). Re-run is idempotent.
  python3 -I scripts/gen-travel-brand.py
"""
import os, subprocess

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
SITES = {
    'qld':  ('QLD Travel', 'QLD', 'Queensland'),
    'nsw':  ('NSW Travel', 'NSW', 'New South Wales'),
    'nt':   ('NT Travel', 'NT', 'Northern Territory'),
    'wa':   ('WA Travel', 'WA', 'Western Australia'),
    'sa':   ('SA Travel', 'SA', 'South Australia'),
    'tas':  ('TAS Travel', 'TAS', 'Tasmania'),
    'vic':  ('VIC Travel', 'VIC', 'Victoria'),
    'aunz': ('AU & NZ Travel', 'AU·NZ', 'Australia & New Zealand'),
}
SERIF = 'C059-Bold'
SANS = 'Nimbus-Sans-Bold'
SANS_REG = 'Nimbus-Sans-Regular'
DARK, LIGHT = '#0f766e', '#14b8a6'

def im(*args):
    subprocess.run(['convert', *args], check=True)

def star(cx, cy, r):
    """A four-point compass star as an ImageMagick polygon."""
    k = r * 0.26
    pts = [(cx, cy - r), (cx + k, cy - k), (cx + r, cy), (cx + k, cy + k), (cx, cy + r), (cx - k, cy + k), (cx - r, cy), (cx - k, cy - k)]
    return 'polygon ' + ' '.join(f'{x:.1f},{y:.1f}' for x, y in pts)

def icon(code, abbr, out, size=512):
    s = size
    tmp = out + '.tmp.png'
    im('-size', f'{s}x{s}', 'xc:none', '(', '-size', f'{s}x{s}', f'gradient:{LIGHT}-{DARK}', ')', '-compose', 'over', '-composite',
       '(', '-size', f'{s}x{s}', 'xc:black', '-fill', 'white', '-draw', f'roundrectangle 0,0 {s-1},{s-1} {s*0.18:.0f},{s*0.18:.0f}', ')',
       '-alpha', 'off', '-compose', 'copy_opacity', '-composite', tmp)
    fs = s * (0.34 if len(abbr) <= 3 else 0.24)
    im(tmp, '-fill', 'white', '-draw', star(s / 2, s * 0.24, s * 0.09),
       '-font', SERIF, '-pointsize', f'{fs:.0f}', '-gravity', 'center', '-annotate', f'+0+{s*0.06:.0f}', abbr,
       '-font', SANS, '-pointsize', f'{s*0.085:.0f}', '-kerning', f'{s*0.012:.1f}', '-annotate', f'+0+{s*0.30:.0f}', 'TRAVEL', out)
    os.remove(tmp)

def wave(*segs):
    """Short line segments along cubic Bezier curves (ImageMagick strokes a `path` or `polyline` with a closing edge)."""
    pts = []
    for (x0, y0), (x1, y1), (x2, y2), (x3, y3) in segs:
        for i in range(41):
            t = i / 40
            x = (1-t)**3*x0 + 3*(1-t)**2*t*x1 + 3*(1-t)*t*t*x2 + t**3*x3
            y = (1-t)**3*y0 + 3*(1-t)**2*t*y1 + 3*(1-t)*t*t*y2 + t**3*y3
            pts.append(f'{x:.1f},{y:.1f}')
    return ' '.join(f'line {a} {b}' for a, b in zip(pts, pts[1:]))

def og(code, name, state, out):
    w, h = 1200, 630
    im('-size', f'{w}x{h}', '-define', 'gradient:angle=135', f'gradient:{DARK}-{LIGHT}',
       '-fill', 'none', '-stroke', 'rgba(255,255,255,0.22)', '-strokewidth', '6',
       '-draw', wave([(0, 520), (260, 470), (520, 575), (780, 530)], [(780, 530), (960, 500), (1100, 470), (1200, 500)]),
       '-draw', wave([(0, 570), (300, 520), (560, 610), (820, 568)], [(820, 568), (1000, 540), (1120, 520), (1200, 545)]),
       '-stroke', 'none', '-fill', 'rgba(255,255,255,0.18)', '-draw', 'circle 600,150 600,96',
       '-fill', 'white', '-draw', star(600, 150, 30),
       '-gravity', 'center', '-font', SERIF, '-pointsize', '84', '-fill', 'white', '-annotate', '+0-12', name,
       '-font', 'Nimbus-Roman-Regular', '-pointsize', '30', '-kerning', '3', '-fill', 'rgba(255,255,255,0.92)', '-annotate', '+0+62', 'TOURS · CARAVAN PARKS · DESTINATION GUIDES',
       '-kerning', '0', '-font', SANS_REG, '-pointsize', '24', '-fill', 'rgba(255,255,255,0.9)', '-annotate', '+0+124', state,
       out)

for code, (name, abbr, state) in SITES.items():
    d = os.path.join(ROOT, 'brand', code); os.makedirs(d, exist_ok=True)
    icon(code, abbr, os.path.join(d, 'icon-512.png'))
    for px, fn in ((192, 'icon-192.png'), (180, 'apple-touch-icon.png'), (32, 'favicon-32.png')):
        im(os.path.join(d, 'icon-512.png'), '-resize', f'{px}x{px}', '-strip', os.path.join(d, fn))
    og(code, name, state, os.path.join(d, 'og.png'))
    im(os.path.join(d, 'og.png'), '-strip', '-define', 'png:compression-level=9', os.path.join(d, 'og.png'))
    print('wrote', code)

# neutral /favicon.ico (no letters, valid for every host)
tmp = os.path.join(ROOT, 'favicon-src.png')
im('-size', '256x256', 'xc:none', '(', '-size', '256x256', f'gradient:{LIGHT}-{DARK}', ')', '-compose', 'over', '-composite',
   '(', '-size', '256x256', 'xc:black', '-fill', 'white', '-draw', 'roundrectangle 0,0 255,255 46,46', ')',
   '-alpha', 'off', '-compose', 'copy_opacity', '-composite', '-fill', 'white', '-draw', star(128, 128, 84), tmp)
im(tmp, '-define', 'icon:auto-resize=48,32,16', os.path.join(ROOT, 'favicon.ico'))
os.remove(tmp)
print('wrote favicon.ico')
