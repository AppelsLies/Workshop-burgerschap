import json, sys, base64, io
import pymupdf as fitz
from PIL import Image, ImageFilter, ImageDraw
src = sys.argv[1]; out = sys.argv[2]
doc = fitz.open(src); page = doc[0]
heads = [i['bbox'] for i in page.get_image_info()]
cen = [(b[0]+32, b[1]+36) for b in heads]   # circle centre inside the 64x66 image
HX, HY, K = 60, 56, 1.0   # our head centre and scale (units per pt)
def near(r):
    cx, cy = (r.x0+r.x1)/2, (r.y0+r.y1)/2
    return min(range(len(cen)), key=lambda k: (cx-cen[k][0])**2+(cy-cen[k][1])**2)
def tr(p, k, dx=0, dy=0):
    return (HX + (p.x - cen[k][0])*K + dx, HY + (p.y - cen[k][1])*K + dy)
def path_d(g, k, dx=0, dy=0):
    d, last = [], None
    for it in g['items']:
        op = it[0]
        if op == 'l': pts = [it[1], it[2]]
        elif op == 'c': pts = [it[1], it[2], it[3], it[4]]
        elif op == 're':
            r = it[1]; pts = None
            a = [tr(fitz.Point(r.x0, r.y0), k, dx, dy), tr(fitz.Point(r.x1, r.y0), k, dx, dy), tr(fitz.Point(r.x1, r.y1), k, dx, dy), tr(fitz.Point(r.x0, r.y1), k, dx, dy)]
            d.append("M%.1f %.1f L%.1f %.1f L%.1f %.1f L%.1f %.1f Z" % (*a[0], *a[1], *a[2], *a[3])); last = None; continue
        else: continue
        s = tr(pts[0], k, dx, dy)
        if last is None or abs(last[0]-s[0]) > .01 or abs(last[1]-s[1]) > .01:
            if d and g.get('closePath'): d.append("Z")
            d.append("M%.1f %.1f" % s)
        q = [tr(p, k, dx, dy) for p in pts[1:]]
        d.append(("L%.1f %.1f" % q[0]) if op == 'l' else ("C%.1f %.1f %.1f %.1f %.1f %.1f" % (*q[0], *q[1], *q[2])))
        last = q[-1]
    if g.get('closePath'): d.append("Z")
    return " ".join(d)
by = {}
for g in page.get_drawings():
    k = near(g['rect']); by.setdefault(k, []).append(g)
hexc = lambda c: "#%02X%02X%02X" % tuple(round(x*255) for x in c)
dark = lambda g: g['fill'] and max(g['fill']) < .2
white = lambda g: g['fill'] and min(g['fill']) > .95
swatch = lambda g: g['fill'] and not dark(g) and not white(g)
def marks(k, pred=dark, dx=0, dy=0):
    return " ".join(path_d(g, k, dx, dy) for g in by.get(k, []) if pred(g))
R = {}
R['ideas'] = [marks(k, white) for k in range(0, 6)]
R['home'] = [marks(k) for k in range(6, 10)]
R['read'] = [marks(k, swatch) for k in range(10, 15)]
R['readColors'] = [hexc(next(g['fill'] for g in by[k] if swatch(g))) for k in range(10, 15)]
R['lang'] = [marks(k) for k in range(15, 20)]
R['rules'] = [marks(k) for k in range(20, 23)]
R['enoughColors'] = [hexc(max((g for g in by[k] if swatch(g)), key=lambda g: g['rect'].width*g['rect'].height)['fill']) for k in range(23, 27)]
R['age'] = [marks(k) for k in range(27, 29)]
# future: the dot at the end of the stroke. Keep it relative to its own stroke, then move it to the end of each age stroke.
def stroke_and_dot(k):
    gs = sorted([g for g in by[k] if dark(g)], key=lambda g: -g['rect'].width*g['rect'].height)
    return gs[0], gs[1:]
def end_of(g):  # lower-right end of a stroke
    r = g['rect']; return (r.x1, r.y0)
fut = []
for k in (29, 30):
    st, dots = stroke_and_dot(k)
    ex, ey = end_of(st)
    variants = []
    for ak in (27, 28):
        last = sorted([g for g in by[ak] if dark(g)], key=lambda g: g['rect'].x1)[-1]
        ax, ay = end_of(last)
        # shift from the legend stroke end to this age stroke end, expressed in our units
        dx = (HX + (ax - cen[ak][0])*K) - (HX + (ex - cen[k][0])*K)
        dy = (HY + (ay - cen[ak][1])*K) - (HY + (ey - cen[k][1])*K)
        variants.append(" ".join(path_d(g, k, dx, dy) for g in dots))
    fut.append(variants)
R['future'] = fut   # future[answer][age answer]
masks = []
R['homeMasks'] = masks
for i,m in enumerate(masks):
    if m: open('mask%d.png'%i,'wb').write(base64.b64decode(m['png'].split(',')[1]))
json.dump(R, open(out, 'w'))
print({k: (len(v) if isinstance(v, list) else len(v)) for k, v in R.items()}, R['readColors'], R['enoughColors'])
print([m and (m['x'], m['y'], m['w'], m['h'], len(m['png'])) for m in masks])
