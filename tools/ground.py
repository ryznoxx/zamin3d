"""Splits the ground around the school into non-overlapping surfaces (asphalt, paving, lawn, pitch ...), so nothing flickers,
   and scatters trees, cars and lamp posts where there is room for them.   python3 tools/ground.py site/js/citydata.js site/js/ground.js"""
import json, math, random, re, sys
import mapbox_earcut as earcut, numpy as np
from shapely.geometry import Polygon, LineString, Point, box, MultiPolygon
from shapely.ops import unary_union, linemerge
from shapely.prepared import prep
from shapely.strtree import STRtree
src = open(sys.argv[1]).read()
def arr(n): return json.loads(re.search(r'export const %s = (\[.*?\n\]);' % n, src, re.S).group(1))
B, RO, LA = arr('BUILDINGS'), arr('ROADS'), arr('LAND')
pts = lambda p: [(p[i], p[i+1]) for i in range(0, len(p), 2)]
R = 420; disc = Point(0, 0).buffer(R, 48); near = box(-74, -74, 62, 62)
house = unary_union([Polygon(pts(b[2])).buffer(0) for b in B if b[1] != '70'] + [box(-22.25, -7.5, 22.25, 7.5)])
line = lambda r: LineString(pts(r[1]))
foot = [r for r in RO if r[0] <= 2.2]; road = [r for r in RO if r[0] > 2.2]
asphalt = unary_union([line(r).buffer(r[0]/2+.35, cap_style='round', join_style='round') for r in road])
yard = box(-22.4, 7.4, 26, 15.7); park = unary_union([box(-19, 43, 21, 47.2), box(-76, 34, -30, 39.4), box(31, 32.6, 62, 38)])
asphalt = unary_union([asphalt, yard, park])
paving = unary_union([line(r).buffer(1.1, cap_style='flat') for r in foot] + [box(-74, 15.7, 24.4, 18.7), box(2.4, -14.7, 5.1, -7.4), box(-22.3, -8.7, 22.3, -7.4), box(22.2, -8.7, 24, 9)])
apron = unary_union([Polygon(pts(b[2])).buffer(0) for b in B]).buffer(1.1, join_style='mitre').difference(house)
pitch0 = box(-38, -50, -7, -25)
pitch = unary_union([pitch0] + [Polygon(pts(l[2])).buffer(0) for l in LA if l[0] == 'pitch'])
bed = box(-21.8, 7.5, 3.0, 8.75); wells = unary_union([box(-21.4, -8.5, 2.5, -7.5), box(5.0, -8.5, 20.8, -7.5)])
gate = box(-24, -25.2, -21, -18)
base = disc.difference(house).difference(wells)
S = {}
S['bed'] = bed
S['pitch'] = pitch.difference(house).intersection(base)
S['asphalt'] = asphalt.difference(unary_union([S['pitch'], bed])).intersection(base)
S['paving'] = unary_union([paving, apron, gate]).difference(unary_union([S['asphalt'], S['pitch'], bed])).intersection(base)
S['soil'] = unary_union([Polygon(pts(l[2])).buffer(0) for l in LA if l[0] == 'farmland']).difference(unary_union([S['asphalt'], S['paving']])).intersection(base)
S['grass'] = base.difference(unary_union(list(S.values())))
clean = lambda g: MultiPolygon(polys(g))
def polys(g): return [] if g.is_empty else [g] if g.geom_type == 'Polygon' else [q for q in getattr(g, 'geoms', []) if q.geom_type == 'Polygon']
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
        if part.is_empty: continue
        V, T = tri(part); 
        if T: out[k+'_'+nm] = [V, T]; tot += len(T)//3
kz = unary_union([S['asphalt']]).boundary.intersection(Point(0, 10).buffer(135)).difference(unary_union([house.buffer(.4), yard.buffer(.2).difference(box(-23, 15.3, 27, 16.2)).difference(box(-23,7,-22,16)), bed.buffer(.2)])).simplify(.08)
K = []
for l in (kz.geoms if hasattr(kz, 'geoms') else [kz]):
    if l.geom_type == 'LineString' and l.length > .8: K.append([round(c, 2) for q in l.coords for c in q])
random.seed(5); grass = prep(S['grass'].buffer(-1.2)); keep = prep(unary_union([house.buffer(4.4), box(-30, 7, 30, 38), pitch0.buffer(2.2)])); T = []; cell = {}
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
th = [[round(x, 2), round(21.0+.25*math.sin(x*3), 2), round(.85+.3*random.random(), 2)] for x in np.arange(-72, 60, 1.75) if not (-1.6 < x-17.8 < 1.6) and not (24 < x < 31.5) and int(x/1.75) % 9 != 4]
posts = [[round(float(x), 1), 22.6, 0] for x in np.arange(-128, 170, 21.5) if not 23 < x < 33] + [[round(float(x), 1), 37.6, 0] for x in np.arange(-117, 170, 43) if not 22 < x < 45]
parkp = prep(S['asphalt'].buffer(.3)); posts = [q for q in posts if not parkp.contains(Point(q[0], q[1]))]
cars = []
def car(x, z, r, k=None): cars.append([round(x, 2), round(z, 2), round(r), random.choice([0, 0, 0, 0, 1, 1, 2, 3, 4, 5]) if k is None else k, random.choice([0, 0, 1, 2])])
for i, x in enumerate(np.arange(-17.2, 20, 2.75)):
    if random.random() < .78: car(float(x), 45.0+random.uniform(-.15, .15), 180*(random.random() < .3)+random.uniform(-2, 2))
for x in np.arange(-74, -31, 2.8):
    if random.random() < .7: car(float(x), 36.8, random.uniform(-2, 2))
for x in np.arange(32.8, 61, 2.8):
    if random.random() < .7: car(float(x), 35.4, random.uniform(-2, 2))
for x, z, r, k in [(-20.6, 12.0, 90, 0), (-15.4, 12.2, 90, 1), (25.0, -12, 1, 0), (24.9, -24, 181, 2), (25, -40, 0, 0), (-42.8+4.2, -21.0, 0, 3), (-60, 26.4, 90, 0), (52, 30.3, -90, 0), (101, 26.0, 90, 4), (-101, 29.8, -90, 1), (-11.0, -14.6, 90, 0)]: car(x, z, r, k)
ok = []
for c in cars:
    if not house.buffer(.8).contains(Point(c[0], c[1])): ok.append(c)
json_ = lambda v: json.dumps(v, separators=(',', ':'))
open(sys.argv[2], 'w').write("// Ground surfaces round the school as non-overlapping triangles, plus where trees, cars and lamp posts stand. Metres, school axes.\n// Roads, buildings and sports grounds: © OpenStreetMap contributors (ODbL). Trees, cars and lamp posts are placed by eye. Generated by tools/ground.py.\nexport const GROUND = {\n"
  + ",\n".join(f"{k}:{json_(v)}" for k, v in out.items()) + "\n};\nexport const KERBS = " + json_(K) + ";\nexport const TREES = " + json_(T) + ";\nexport const THUJAS = " + json_(th) + ";\nexport const POSTS = " + json_(posts) + ";\nexport const CARS = " + json_(ok) + ";\n")
print('tris', tot, {k: len(v[1])//3 for k, v in out.items()}, 'kerbs', len(K), 'trees', len(T), 'thujas', len(th), 'posts', len(posts), 'cars', len(ok))
