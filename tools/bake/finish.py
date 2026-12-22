# Raw light -> denoised, padded, square-root encoded WebP.  python3 finish.py <bakeDir> <site/lm> [denoise 0/1] [storeys]
import sys, json, numpy as np, os
from multiprocessing import Pool
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
import pyoidn as o
src, out = sys.argv[1], sys.argv[2]; dn = len(sys.argv) < 4 or sys.argv[3] != '0'; os.makedirs(out, exist_ok=True); M = json.load(open(f'{src}/meta.json')); PAD = 12

smooth = lambda img: o.denoise(np.ascontiguousarray(img, dtype=np.float32), filter_type='RTLightmap')  # OpenImageDenoise

def fill(a, ok):  # nearest good neighbour
    if ok.all() or not ok.any(): return a
    i = nd.distance_transform_edt(~ok, return_distances=False, return_indices=True); return a[tuple(i)]

def storey(st):
    A = M['atlas'][st]
    W, H = A['w'], A['h']; r = np.fromfile(f'{src}/lm-{st}.f32', 'f4').reshape(H, W, 7); ok = r[..., 6]; ch = [c[1:] for c in M['charts'] if c[0] == st]; led, sky = r[..., :3].copy(), r[..., 3:6].copy()
    # charts get wide borders so that the denoiser never mixes neighbours
    x = y = rh = 0; BW = 3072; place = []
    for i in sorted(range(len(ch)), key=lambda i: -ch[i][3]):
        cx, cy, w, h = ch[i]; ww, hh = w + 2 * PAD, h + 2 * PAD
        if x + ww > BW: x = 0; y += rh; rh = 0
        place.append((i, x, y)); x += ww; rh = max(rh, hh)
    big = [np.zeros((y + rh, BW, 3), 'f4') for _ in range(2)]
    for i, X, Y in place:
        cx, cy, w, h = ch[i]; good = ok[cy:cy + h, cx:cx + w] == 1
        for b, s in zip(big, (led, sky)): c = fill(s[cy:cy + h, cx:cx + w], good) if good.any() else s[cy:cy + h, cx:cx + w]; b[Y:Y + h + 2 * PAD, X:X + w + 2 * PAD] = np.pad(c, ((PAD, PAD), (PAD, PAD), (0, 0)), 'edge')
    if dn: big = [smooth(b) for b in big]
    for i, X, Y in place:
        cx, cy, w, h = ch[i]
        for b, s in zip(big, (led, sky)): s[cy:cy + h, cx:cx + w] = b[Y + PAD:Y + PAD + h, X + PAD:X + PAD + w]
    v = np.fromfile(f'{src}/vl-{st}.f32', 'f4').reshape(-1, 7); n = len(v); tri = np.fromfile(f'{src}/vi-{st}.u32', 'u4').reshape(-1, 3); N = np.fromfile(f'{src}/vn-{st}.f32', 'f4').reshape(-1, 3); vv = v[:, :6].copy(); good = v[:, 6] > 0
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    for k in range(6):  # vertices buried in other things borrow from neighbours, then a light smoothing along each face
        w = np.where(good[e[:, 1]], 1., 0.) * (1 if k < 3 else np.clip((N[e[:, 0]] * N[e[:, 1]]).sum(1), 0, 1) ** 4); s = np.zeros((n, 6)); c = np.zeros(n); np.add.at(c, e[:, 0], w)
        for q in range(6): s[:, q] = np.bincount(e[:, 0], vv[e[:, 1], q] * w, n)
        m = c > 0
        if k < 3: b = m & ~good; vv[b] = s[b] / c[b, None]; good = good | b
        elif dn: keep = .5; vv[m] = vv[m] * keep + s[m] / c[m, None] * (1 - keep)
    bad = np.nonzero(~good)[0]
    if len(bad): Pp = np.fromfile(f'{src}/vp-{st}.f32', 'f4').reshape(-1, 3); g = np.nonzero(good)[0]; f = lambda i: np.concatenate([Pp[i], N[i] * .25], 1); vv[bad] = vv[g[cKDTree(f(g)).query(f(bad))[1]]]
    a = np.concatenate([led[ok > 0], vv[:, :3]]); b = np.concatenate([sky[ok > 0], vv[:, 3:]]); sc = [float(np.clip(np.percentile(a, 99.93), .02, 8)), float(np.clip(np.percentile(b, 99.93), .02, 3))]
    enc = lambda z, s: (np.sqrt(np.clip(z / s, 0, 1)) * 255 + .5).astype('u1')
    full = lambda z: fill(z, ok > 0)
    Image.fromarray(enc(full(led), sc[0])).save(f'{out}/{st}-led.webp', quality=94, method=6); Image.fromarray(enc(full(sky), sc[1])).save(f'{out}/{st}-sky.webp', quality=94, method=6)
    rows = (n + 2047) // 2048; P = np.zeros((rows * 2 * 2048, 3), 'u1'); P[:n] = enc(vv[:, :3], sc[0]); P[rows * 2048:rows * 2048 + n] = enc(vv[:, 3:], sc[1]); Image.fromarray(P.reshape(rows * 2, 2048, 3)).save(f'{out}/{st}-v.webp', lossless=True, quality=60, method=4)
    e = {'rows': rows, 'sc': [round(s, 4) for s in sc]}; print(st, f'{W}x{H}', 'scale', e['sc'], 'mean led %.3f sky %.3f' % (led[ok > 0].mean(), sky[ok > 0].mean()), 'hidden', int((ok == .5).sum()), 'KB', [os.path.getsize(f'{out}/{st}-{k}.webp') // 1024 for k in ('led', 'sky', 'v')], flush=True)
    return st, e

if __name__ == '__main__':
    pick = sys.argv[4] if len(sys.argv) > 4 else 'b1234x'; todo = [s for s in M['atlas'] if s in pick and os.path.exists(f'{src}/vl-{s}.f32')]; f = f'{out}/index.json'; index = json.load(open(f)) if os.path.exists(f) else {}
    with Pool(3) as pool: index.update(dict(pool.map(storey, todo, 1)))
    json.dump(index, open(f, 'w'))
