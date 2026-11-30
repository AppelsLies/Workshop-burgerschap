import json, re, io, base64, sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops
R = json.load(open(sys.argv[1]))
HX, HY, HR = 60, 56, 24
S = 10
def subpaths(d):
    toks = re.findall(r'[MLCZ]|-?\d+\.?\d*', d); i = 0; cur = []; out = []; p = None
    while i < len(toks):
        t = toks[i]
        if t == 'M':
            if cur: out.append(cur)
            p = (float(toks[i+1]), float(toks[i+2])); cur = [p]; i += 3
        elif t == 'L':
            p = (float(toks[i+1]), float(toks[i+2])); cur.append(p); i += 3
        elif t == 'C':
            c = [float(x) for x in toks[i+1:i+7]]; p0 = p
            for k in range(1, 9):
                u = k/8; a = (1-u)**3; b = 3*u*(1-u)**2; cc = 3*u*u*(1-u); dd = u**3
                cur.append((a*p0[0]+b*c[0]+cc*c[2]+dd*c[4], a*p0[1]+b*c[1]+cc*c[3]+dd*c[5]))
            p = (c[4], c[5]); i += 7
        else: i += 1
    if cur: out.append(cur)
    return out
masks = []
for d in R['home']:
    W, H = 120*S, 112*S
    ink = Image.new('L', (W, H), 0); dr = ImageDraw.Draw(ink)
    for sp in subpaths(d):
        if len(sp) > 2: dr.polygon([(x*S, y*S) for x, y in sp], fill=255)
    head = Image.new('L', (W, H), 0); ImageDraw.Draw(head).ellipse([(HX-HR+.5)*S, (HY-HR+.5)*S, (HX+HR-.5)*S, (HY+HR-.5)*S], fill=255)
    both = ImageChops.lighter(ink, head)
    closed = both
    for _ in range(3): closed = closed.filter(ImageFilter.MaxFilter(9))
    for _ in range(3): closed = closed.filter(ImageFilter.MinFilter(9))
    outside = closed.copy(); ImageDraw.floodfill(outside, (0, 0), 128)
    inner = outside.point(lambda v: 255 if v == 0 else 0)     # enclosed and not ink
    # also everything the closing added is "inside" (gaps between line and head)
    added = ImageChops.subtract(closed, both)
    pocket = ImageChops.lighter(inner, added)
    pocket = ImageChops.subtract(pocket, head).filter(ImageFilter.MaxFilter(5))
    bb = pocket.getbbox()
    sm = pocket.crop(bb).resize(((bb[2]-bb[0])//2, (bb[3]-bb[1])//2))
    buf = io.BytesIO(); sm.save(buf, 'PNG', optimize=True)
    masks.append({"x": bb[0]/S, "y": bb[1]/S, "w": (bb[2]-bb[0])/S, "h": (bb[3]-bb[1])/S, "png": "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()})
    prev = Image.merge('RGB', (pocket, ImageChops.lighter(ink, head.point(lambda v: v//3)), ink)); prev.crop((300, 0, 1200, 900)).resize((300, 300)).save('pk%d.png' % len(masks))
R['homeMasks'] = masks
json.dump(R, open(sys.argv[1], 'w'))
print([(m['x'], m['y'], m['w'], m['h'], len(m['png'])) for m in masks])
