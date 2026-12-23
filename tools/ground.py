"""Splits the ground around the school into non-overlapping surfaces (asphalt, paving, lawn, pitch ...), so nothing flickers,
   and scatters trees, cars and lamp posts where there is room for them.   python3 tools/ground.py site/js/citydata.js site/js/ground.js"""
import json, math, random, re, sys
import mapbox_earcut as earcut, numpy as np
import shapely
from shapely.geometry import Polygon, LineString, Point, box, MultiPolygon
from shapely.ops import unary_union, linemerge
from shapely.prepared import prep
from shapely.strtree import STRtree
src = open(sys.argv[1]).read()
def arr(n): return json.loads(re.search(r'export const %s = (\[.*?\n\]);' % n, src, re.S).group(1))
B, RO, LA = arr('BUILDINGS'), arr('ROADS'), arr('LAND')
pts = lambda p: [(p[i], p[i+1]) for i in range(0, len(p), 2)]
R = 420; disc = Point(0, 0).buffer(R, 48); near = box(-74, -74, 62, 62)
house = unary_union([Polygon(pts(b[2])).buffer(0) for b in B if b[1] != '70'] + [box(-15.92, -7.5, 18.8, 7.5).difference(box(15.42, 6.2, 19, 8))])
line = lambda r: LineString(pts(r[1]))
foot = [r for r in RO if r[0] <= 2.2]; road = [r for r in RO if r[0] > 2.2]
asphalt = unary_union([line(r).buffer(r[0]/2+.35, cap_style='round', join_style='round') for r in road])
yard = unary_union([box(-22, 13, 24, 15.7), box(-17, -31, 20, -8.4)]); park = box(-54, 30.5, -14, 36)
asphalt = unary_union([asphalt, yard, park])
paving = unary_union([line(r).buffer(1.1, cap_style='flat') for r in foot] + [box(-22, 6, 24, 13), box(-16, -8.7, 19, -7.4), box(18.7, -8.7, 24, 9), box(-22.5, -8.7, -15.8, 9), box(-74, 17.6, 22, 19.4)])
apron = unary_union([Polygon(pts(b[2])).buffer(0) for b in B]).buffer(1.1, join_style='mitre').difference(house)
pitch0 = box(-15, -30, 9, -14)
pitch = unary_union([pitch0] + [Polygon(pts(l[2])).buffer(0) for l in LA if l[0] == 'pitch'])
bed = Polygon(); wells = unary_union([box(-15.6, -8.5, 2.5, -7.5), box(5.0, -8.5, 14.9, -7.5)])
gate = Polygon()
base = disc.difference(house).difference(wells)
def polys(g): return [] if g.is_empty else [g] if g.geom_type == 'Polygon' else [q for h in getattr(g, 'geoms', []) for q in polys(h)]
clean = lambda g: MultiPolygon(polys(shapely.set_precision(g, .001)))      # areas only: overlays also leave stray lines behind
S = {}
S['bed'] = clean(bed)
S['pitch'] = clean(pitch.difference(house).intersection(base))
S['asphalt'] = clean(asphalt.difference(unary_union([S['pitch'], bed])).intersection(base))
S['paving'] = clean(unary_union([paving, apron, gate]).difference(unary_union([S['asphalt'], S['pitch'], bed])).intersection(base))
S['soil'] = clean(unary_union([Polygon(pts(l[2])).buffer(0) for l in LA if l[0] == 'farmland']).difference(unary_union([S['asphalt'], S['paving']])).intersection(base))
S['grass'] = clean(base.difference(unary_union(list(S.values()))))
S = {k: clean(g.buffer(0)) for k, g in S.items()}
def tri(g):
    V, T = [], []
    for p in polys(g.buffer(0)):
        p = p.simplify(.03)
        if p.area < .25: continue
        rings = [list(p.exterior.coords)[:-1]]+[list(i.coords)[:-1] for i in p.interiors]
        v = np.array([q for r in rings for q in r], dtype=np.float64); e = np.cumsum([len(r) for r in rings]).astype(np.uint32)
        t = earcut.triangulate_float64(v, e); o = len(V)//2; V += [round(float(c), 2) for q in v for c in q]; 
        t = t.reshape(-1, 3)
        for a, b, c in t:
            A, Bb, C = v[a], v[b], v[c]; ar = (Bb[0]-A[0])*(C[1]-A[1])-(Bb[1]-A[1])*(C[0]-A[0])
            T += [int(a+o), int(c+o), int(b+o)] if ar > 0 else [int(a+o), int(b+o), int(c+o)]      # counter-clockwise seen from above (z points down on the plan)
    return V, T
out = {}; tot = 0
def grid(g, n):                                                                  # cut big sheets so that far light samples stay local
    x0, z0, x1, z1 = g.bounds; r = []
    for i in range(n):
        for j in range(n): r.append(g.intersection(box(x0+(x1-x0)*i/n, z0+(z1-z0)*j/n, x0+(x1-x0)*(i+1)/n, z0+(z1-z0)*(j+1)/n)))
    return r
for k, g in S.items():
    for nm, part in (('n', g.intersection(near)), ('f', g.difference(near))):
        if g.is_empty or part.is_empty: continue
        V, T = tri(part); 
        if T: out[k+'_'+nm] = [V, T]; tot += len(T)//3
kz = unary_union([S['asphalt']]).boundary.intersection(Point(0, 10).buffer(135)).difference(unary_union([house.buffer(.4), yard.buffer(.3)])).simplify(.08)
K = []
for l in (kz.geoms if hasattr(kz, 'geoms') else [kz]):
    if l.geom_type == 'LineString' and l.length > .8: K.append([round(c, 2) for q in l.coords for c in q])
random.seed(5); grass = prep(S['grass'].buffer(-1.2)); keep = prep(unary_union([house.buffer(4.4), box(-22, 7, 24, 22), pitch0.buffer(2.2)])); T = []; cell = {}
roadd = unary_union([line(r) for r in road])
def free(x, z, d):
    for i in range(int((x-d)//8), int((x+d)//8)+1):
        for j in range(int((z-d)//8), int((z+d)//8)+1):
            for a, b in cell.get((i, j), []):
                if math.hypot(a-x, b-z) < d: return False
    return True
def addt(x, z, s, k): T.append([round(x, 1), round(z, 1), round(s, 2), k]); cell.setdefault((int(x//8), int(z//8)), []).append((x, z))
for it in range(16000):
    rr = (135 if it < 8000 else 330)*math.sqrt(random.random()); a = random.random()*math.tau; x, z = rr*math.cos(a), rr*math.sin(a); p = Point(x, z)
    if not grass.contains(p) or keep.contains(p): continue
    d = roadd.distance(p); lim = 5.6 if rr < 130 else 8.5 if rr < 220 else 11
    if d > 15 and random.random() < .55: continue
    if free(x, z, lim) and len(T) < (190 if it < 8000 else 400): addt(x, z, .75+.55*random.random(), random.choice([0, 0, 1, 1, 2]))
thok = prep(S['grass'].buffer(-.4)); th = [[round(float(x), 2), round(20.6+.25*math.sin(x*3), 2), round(.85+.3*random.random(), 2)] for x in np.arange(-60, 2, 1.75) if int(x/1.75) % 9 != 4]; th = [q for q in th if thok.contains(Point(q[0], q[1]))]
postok = prep(unary_union([S['grass'], S['paving']]).buffer(-.3)); posts = [[round(float(x), 1), 19.0, 0] for x in np.arange(-91, 40, 21.5)] + [[round(float(x), 1), 29.6, 0] for x in np.arange(-52, 0, 18)]; posts = [q for q in posts if postok.contains(Point(q[0], q[1]))]
cars = []
def car(x, z, r, k=None): cars.append([round(x, 2), round(z, 2), round(r), random.choice([0, 0, 0, 0, 1, 1, 2, 3, 4, 5]) if k is None else k, random.choice([0, 0, 1, 2])])
for x in np.arange(-52, -15, 2.8):
    if random.random() < .75: car(float(x), 33.6, random.uniform(-2, 2))
for x, z, r, k in [(-19.4, 14.1, 90, 1), (-38, 14.0, 90, 0), (-66, 14.2, -90, 3), (13.4, -15.5, 1, 0), (13.6, -21.5, 181, 2), (17.2, -26, 0, 0)]: car(x, z, r, k)
ok = []
for c in cars:
    if not house.buffer(.8).contains(Point(c[0], c[1])): ok.append(c)
json_ = lambda v: json.dumps(v, separators=(',', ':'))
open(sys.argv[2], 'w').write("// Ground surfaces round the school as non-overlapping triangles, plus where trees, cars and lamp posts stand. Metres, school axes.\n// Roads, buildings and sports grounds: © OpenStreetMap contributors (ODbL). Trees, cars and lamp posts are placed by eye. Generated by tools/ground.py.\nexport const GROUND = {\n"
  + ",\n".join(f"{k}:{json_(v)}" for k, v in out.items()) + "\n};\nexport const KERBS = " + json_(K) + ";\nexport const TREES = " + json_(T) + ";\nexport const THUJAS = " + json_(th) + ";\nexport const POSTS = " + json_(posts) + ";\nexport const CARS = " + json_(ok) + ";\n")
print('tris', tot, {k: len(v[1])//3 for k, v in out.items()}, 'kerbs', len(K), 'trees', len(T), 'thujas', len(th), 'posts', len(posts), 'cars', len(ok))
