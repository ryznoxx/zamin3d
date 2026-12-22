"""Tiling material textures for the school model, computed from noise (no photographs used).
   Every layer is seamless. Writes site/tex/mNN.webp (colour) and hNN.webp (height) plus a contact sheet."""
import numpy as np, sys, os
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
from concurrent.futures import ProcessPoolExecutor
N = 1024
OUT = sys.argv[1]; SHEET = sys.argv[2] if len(sys.argv) > 2 else None
fy, fx = np.meshgrid(np.fft.fftfreq(N)*N, np.fft.fftfreq(N)*N, indexing='ij')
Y, X = np.mgrid[0:N, 0:N]/N

def noise(seed, beta=1.6, lo=1, hi=512, ax=1., ay=1.):
    """tileable spectral noise, zero mean, unit variance; ax/ay stretch the frequency axes"""
    r = np.random.default_rng(seed)
    f = np.hypot(fx*ax, fy*ay)
    a = np.where((f >= lo) & (f <= hi), np.maximum(f, 1e-6)**(-beta), 0)
    n = np.real(np.fft.ifft2(np.fft.fft2(r.standard_normal((N, N)))*a))
    n -= n.mean(); return n/(n.std()+1e-9)
def warp(img, dx, dy):
    return nd.map_coordinates(img, [(Y*N+dy) % N, (X*N+dx) % N], order=1, mode='grid-wrap')
def mix(a, b, t): t = np.clip(t, 0, 1)[..., None]; return np.asarray(a)*(1-t)+np.asarray(b)*t
def ss(a, b, x): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)
def col(*c): return np.array(c)/255.
def cells(seed, n):
    """tileable Worley noise: distance to nearest, second nearest, id"""
    r = np.random.default_rng(seed); p = r.random((n, 2)); from scipy.spatial import cKDTree
    q = np.concatenate([p+[i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)]); t = cKDTree(q)
    d, i = t.query(np.stack([Y.ravel(), X.ravel()], 1), k=2, workers=1)
    return d[:, 0].reshape(N, N)*np.sqrt(n), d[:, 1].reshape(N, N)*np.sqrt(n), (i[:, 0] % n).reshape(N, N)
def norm(h): h = h-h.min(); return h/(h.max()+1e-9)

def paint():
    n = noise(1, .4, 40, 400); g = noise(2, 1.8, 1, 8)
    return np.repeat((.965+.006*n+.006*g)[..., None], 3, 2), norm(noise(3, .9, 30, 300))
def plaster():
    n = noise(4, .1, 60, 512); g = noise(5, 1.6, 1, 20)
    return np.repeat((.94+.018*n+.014*g)[..., None], 3, 2), norm(n+.4*g)
def veins(seed, s=1.):
    a = noise(seed, 1.7, 1, 90); w = warp(a, 60*noise(seed+1, 2, 1, 12), 60*noise(seed+2, 2, 1, 12))
    v = np.exp(-(w/.045/s)**2)*ss(-.6, 1.4, noise(seed+3, 2, 1, 6))
    b = noise(seed+4, 1.6, 2, 200); w2 = warp(b, 30*noise(seed+5, 2, 1, 14), 30*noise(seed+6, 2, 1, 14))
    return v, np.exp(-(w2/.03)**2)*ss(.1, 1.6, noise(seed+7, 2, 1, 6)), noise(seed+8, 2., 1, 10)
def marble():
    """white porcelain with soft grey veins that run across the slab, eight different tiles of 1.2 x 0.6 m"""
    def field(seed, hi, ax, k):  # long lines: noise stretched along x, sheared so that they climb, then shaken a little
        a = noise(seed, 1.9, 1, hi, ax, 1.); a = warp(a, 0, X*N); return warp(a, k*noise(seed+1, 1.5, 3, 60), k*noise(seed+2, 1.5, 3, 60))
    def line(f, w): return np.exp(-(f/w)**2)
    big, few = field(61, 7, 2., 9), field(71, 16, 2.6, 7); on, on2 = ss(-.5, 1.1, noise(81, 2, 1, 7)), ss(.1, 1.5, noise(82, 2, 1, 9)); wd = .022+.03*ss(-1, 1.6, noise(83, 1.8, 1, 14))
    v = line(big, wd)*on; halo = line(big, .30)*on; w = line(few, .02)*on2; c = noise(84, 2.1, 1, 9)
    im = mix(col(243, 244, 245), col(227, 229, 233), ss(-.4, 2.4, c)*.5); im = mix(im, col(205, 208, 214), halo*.34); im = mix(im, col(150, 154, 163), v*.5); im = mix(im, col(172, 175, 182), w*.4)
    r = np.random.default_rng(5); th, tw = 256, 512; ink = v+.5*w+.25*halo; out = np.zeros((N, N, 3)); C = []
    for _ in range(90): oy, ox, a, b = *r.integers(0, N, 2), *r.integers(0, 2, 2); C.append((np.roll(ink, (oy, ox), (0, 1))[:th, :tw].mean(), oy, ox, a, b))
    C.sort(); pick = [C[int(q*89)] for q in (.12, .7, .4, .9, .55, .22, .8, .32)]  # quiet and lively tiles next to each other
    for n, (_, oy, ox, a, b) in enumerate(pick):
        j, i = divmod(n, 2); t = np.roll(im, (oy, ox), (0, 1))[:th, :tw]; t = t[:, ::-1] if a else t; t = t[::-1, ::-1] if b else t
        out[j*th:(j+1)*th, i*tw:(i+1)*tw] = t*(1-.018*r.random())
    gx = np.minimum(X*N % tw, tw-(X*N % tw)); gy = np.minimum(Y*N % th, th-(Y*N % th)); g = np.minimum(gx, gy)
    k = 1-ss(.4, 1.5, g); return mix(out, col(176, 178, 180), k*.8), 1-ss(3.2, .2, g)
def greytile():
    out = np.zeros((N, N, 3)); r = np.random.default_rng(8); t = 256
    v, w, c = veins(40, 1.6); f = noise(49, .5, 60, 500)
    im = mix(mix(mix(col(206, 208, 211), col(184, 187, 192), ss(-1.2, 1.8, c)), col(158, 161, 167), v*.5), col(224, 225, 227), w*.5)+(.008*f)[..., None]
    for j in range(4):
        for i in range(4):
            oy, ox = r.integers(0, N, 2); s = np.roll(im, (oy, ox), (0, 1))[:t, :t]
            if r.random() < .5: s = s.transpose(1, 0, 2)
            out[j*t:(j+1)*t, i*t:(i+1)*t] = s*(1-.035*r.random())
    g = np.minimum(np.minimum(X*N % t, t-(X*N % t)), np.minimum(Y*N % t, t-(Y*N % t)))
    return mix(out, col(122, 124, 128), (1-ss(.7, 2.0, g))*.9), 1-ss(3.4, .4, g)
def wood(seed, light, dark, crack, k=1., contrast=1., knots=0):
    """vertical grain"""
    wob = noise(seed, 2.1, 1, 14, 1, 2.2)*.018*k
    long = noise(seed+1, 1.25, 2, 512, 1, 26); fine = noise(seed+2, .35, 40, 512, 1, 46)
    ring = np.zeros((N, N)); u = X+wob
    low = noise(seed+3, 2.0, 1, 7, 1, 3.4)
    ring = .5+.5*np.sin(2*np.pi*(u*0+low*3.1*k)+1.4*warp(long, 0, 0)*.5)
    t = np.clip(.42+.20*long*contrast+.34*(ring-.5)*contrast+.07*fine, 0, 1)
    out = mix(light, dark, t)
    pores = ss(1.25, 2.6, noise(seed+4, .2, 60, 512, 1, 60)); out = mix(out, crack, pores*.62*contrast)
    if knots:
        r = np.random.default_rng(seed+9)
        for _ in range(knots):
            cx, cy = r.random(2); s = .008+.012*r.random()
            dx = (X-cx+.5) % 1-.5; dy = (Y-cy+.5) % 1-.5; d = np.hypot(dx, dy*.42)/s
            out = mix(out, crack, np.exp(-d**2)*.85); out = mix(out, dark, np.exp(-((d-2.0)/.9)**2)*.45)
    return np.clip(out, 0, 1), norm(-(pores*.8+.25*norm(long)))
def oak():
    a, h = wood(60, col(214, 176, 134), col(188, 143, 99), col(150, 108, 72), 1.1, .85)
    b, h2 = wood(70, col(211, 172, 130), col(186, 142, 98), col(150, 108, 72), .9, .8)
    s = 512; out = a.copy(); H = h.copy(); out[:, s:] = np.roll(b, 211, 0)[:, s:]*.985; H[:, s:] = h2[:, s:]
    g = np.minimum(X*N % s, s-(X*N % s)); k = 1-ss(.6, 2.2, g)
    return mix(out, col(92, 62, 40), k*.85), np.clip(.75+.12*H, 0, 1)*(1-.7*k)
def slat():
    a, h = wood(80, col(206, 164, 116), col(176, 131, 84), col(128, 90, 56), 1., .8)
    n = 12; p = (X*n) % 1; idx = np.floor(X*n); r = np.random.default_rng(9).random(n)*.09
    for i in range(n): a[:, int(i*N/n):int((i+1)*N/n)] = np.roll(a[:, int(i*N/n):int((i+1)*N/n)], int(r[i]*7000), 0)*(1.02-r[i])
    d = np.abs(p-.5); top = 1-ss(.285, .315, d); edge = np.exp(-((d-.285)/.022)**2)
    out = mix(col(38, 27, 18), a, top); out = np.clip(out*(1-.18*edge[..., None]), 0, 1)
    return out, np.clip(top*.9+.08*h*top, 0, 1)
def desk():
    a, h = wood(90, col(206, 158, 100), col(158, 108, 60), col(96, 62, 34), 1.35, 1.25, 7)
    return a, np.clip(.6+.4*h, 0, 1)
def moss():
    d, e, i = cells(3, 420); d2, e2, i2 = cells(4, 2600); n = noise(5, 1.4, 2, 60); f = noise(6, .2, 80, 512)
    b = 1-ss(0, 1.05, d); b2 = 1-ss(0, .95, d2); h = np.clip(.55*b+.34*b2+.05*n+.03*f, 0, 1)
    r = np.random.default_rng(7).random(420)[i]
    c = mix(col(38, 62, 14), col(118, 160, 44), ss(.12, .82, h)); c = mix(c, col(150, 186, 66), ss(.6, 1., h)*.7)
    return np.clip(c*(.84+.3*r)[..., None]+(.02*f)[..., None], 0, 1), h
def grid():
    n = 8; px, py = (X*n) % 1, (Y*n) % 1; d = np.minimum(np.minimum(px, 1-px), np.minimum(py, 1-py))
    blade = 1-ss(.055, .085, d); deep = ss(.05, .5, d); c = noise(12, 1.6, 1, 20)
    out = mix(col(20, 20, 22), col(7, 7, 8), deep); out = np.clip(out+(.006*c*deep)[..., None], 0, 1)
    return mix(out, col(47, 48, 51), blade), blade
def ribbed():
    n = 12; p = (X*n) % 1; d = np.abs(p-.5); top = 1-ss(.33, .42, d); bead = np.exp(-(d/.03)**2)*.0
    v = noise(14, 1.9, 1, 12, 1, 5); f = noise(15, .3, 60, 512)
    out = mix(col(31, 42, 50), col(58, 77, 90), top); out *= (1+.045*v+.012*f)[..., None]
    return np.clip(out, 0, 1), top
def sport():
    f = noise(16, .15, 90, 512); g = noise(17, 1.7, 1, 16)
    return np.clip(col(60, 104, 170)*(1+.05*f+.03*g)[..., None], 0, 1), norm(f)
def tatami():
    n = 32; px, py = (X*n) % 1, (Y*n*2) % 1; o = np.floor(Y*n*2) % 2
    w = np.sin(np.pi*((X*n+.5*o) % 1))**.6*np.sin(np.pi*py)**.5; f = noise(18, .3, 60, 512)
    k = np.zeros((N, N)); t = X*N; amp = 11
    for ax, bx in ((X, Y), (Y, X)):
        s = np.sign(np.sin(2*np.pi*bx*10)); edge = np.abs(((ax*N+amp*s+N/2) % N)-N/2); k = np.maximum(k, 1-ss(.8, 2.6, edge))
    v = .80+.07*(w-.6)+.012*f; return np.repeat(np.clip(v*(1-.6*k), 0, 1)[..., None], 3, 2), np.clip(w*(1-k), 0, 1)
def fabric():
    n = 128; px, py = (X*n) % 1, (Y*n) % 1; o = (np.floor(X*n)+np.floor(Y*n)) % 2
    w = np.where(o > 0, np.sin(np.pi*px), np.sin(np.pi*py)); r = np.random.default_rng(6)
    m = nd.zoom(r.random((256, 256)), 4, order=0); f = noise(22, 1.2, 2, 120)
    return np.repeat(np.clip(.60+.16*w+.20*(m-.5)+.02*f, 0, 1)[..., None], 3, 2), np.clip(w, 0, 1)
def concrete():
    a = noise(23, 1.7, 1, 200); b = noise(24, .5, 40, 512); d, e, i = cells(25, 900); pit = np.exp(-(d/.10)**2)*(np.random.default_rng(3).random(900)[i] < .22)
    v = .70+.030*a+.014*b-.22*pit; return np.clip(v[..., None]*col(252, 253, 255), 0, 1), norm(-pit*2+.25*a+.2*b)
def granite():
    d, e, i = cells(26, 16000); r = np.random.default_rng(4).random(16000)[i]; b = noise(27, 1.5, 1, 30)
    v = np.where(r < .14, .30, np.where(r < .34, .56, np.where(r < .78, .74, .88)))
    v = nd.gaussian_filter(v, .8, mode='wrap')+.012*b; return np.clip(v[..., None]*col(250, 252, 255), 0, 1), norm(noise(28, .4, 40, 512))
def asphalt():
    d, e, i = cells(29, 14000); r = np.random.default_rng(5).random(14000)[i]; b = noise(30, 1.8, 1, 40); f = noise(31, .1, 80, 512)
    v = .40+.10*(r-.5)*(1-ss(.35, .75, d))+.028*b+.025*f; c = warp(noise(32, 1.8, 1, 60), 20*noise(33, 1.5, 2, 40), 20*noise(34, 1.5, 2, 40))
    crack = np.exp(-(c/.012)**2)*ss(.7, 1.7, noise(35, 2, 1, 5)); v = v*(1-.42*crack)
    return np.clip(v[..., None]*col(255, 253, 248), 0, 1), norm((1-ss(.2, .8, d))*.6+.25*f-1.4*crack)
def brickwork(nx, ny, joint, body, mortar, seed, var=.10, chip=.35):
    row = np.floor(Y*ny); u = (X*nx+.5*(row % 2)) % nx; p, q = u % 1, (Y*ny) % 1; iid = (np.floor(u)+row*nx).astype(int)
    r = np.random.default_rng(seed); a, b = r.random(nx*ny)[iid], r.random(nx*ny)[iid]; n1 = noise(seed+1, .7, 20, 512); n2 = noise(seed+2, 1.7, 1, 60)
    jx, jy = joint; e = np.minimum(np.minimum(p, 1-p)/jx, np.minimum(q, 1-q)/jy)+.16*chip*n1
    k = ss(.42, .75, e); c = body*(1+var*(a-.5)*2+.045*n1+.03*n2)[..., None]; c = c*np.stack([1+.06*(b-.5), 1-.05*(b-.5), 1-.12*(b-.5)], 2)
    return np.clip(mix(mortar*(1+.05*n1)[..., None], c, k), 0, 1), np.clip(k*.85+.08*n1, 0, 1)
def brick(): return brickwork(8, 16, (.045, .15), col(196, 112, 78), col(196, 186, 172), 50, .13, .5)
def paving(): return brickwork(8, 16, (.03, .06), col(168, 166, 161), col(108, 106, 102), 54, .09, .35)
def grass():
    im = Image.new('RGB', (N, N), (58, 82, 30)); d = ImageDraw.Draw(im); r = np.random.default_rng(11)
    for k in range(26000):
        x, y = r.random(2)*N; a = r.normal(-np.pi/2, .7); l = r.uniform(8, 24); t = k/26000; g = r.uniform(.75, 1.2)*(0.55+.5*t)
        c = tuple(int(np.clip(v*g, 0, 255)) for v in ((122, 156, 62) if r.random() < .82 else (164, 168, 84)))
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if -30 < x+ox < N+30 and -30 < y+oy < N+30: d.line([x+ox, y+oy, x+ox+l*np.cos(a), y+oy+l*np.sin(a)], fill=c, width=2)
    a = np.asarray(im)/255.; b = noise(12, 2, 1, 10); return np.clip(a*(1+.07*b)[..., None], 0, 1), norm(a.mean(2))
def roof():
    b = noise(56, 1.8, 1, 60); f = noise(57, .1, 80, 512); s = np.minimum(X*4 % 1, 1-(X*4 % 1)); k = 1-ss(.006, .016, s)
    return np.clip((.36+.03*b+.03*f-.10*k)[..., None]*col(250, 252, 255), 0, 1), norm(f*.3+k)
def foliage():
    r = np.random.default_rng(13); im = Image.new('RGB', (N, N), (24, 40, 14)); H = Image.new('L', (N, N), 20)
    d = ImageDraw.Draw(im); dh = ImageDraw.Draw(H); K = 5200
    for k in range(K):
        x, y = r.random(2)*N; a = r.random()*2*np.pi; l = r.uniform(20, 40); w = l*.42; t = k/K; g = (.34+.66*t)*r.uniform(.82, 1.15); warm = r.random()
        c = tuple(int(np.clip(v*g, 0, 255)) for v in (118+36*warm, 158, 62)); hh = int(30+215*t); u, v = np.cos(a), np.sin(a)
        pts = [(-l/2, 0), (-l*.2, w/2), (l*.18, w*.42), (l/2, 0), (l*.18, -w*.42), (-l*.2, -w/2)]
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                X0, Y0 = x+ox, y+oy
                if -40 < X0 < N+40 and -40 < Y0 < N+40:
                    P = [(X0+px*u-py*v, Y0+px*v+py*u) for px, py in pts]; d.polygon(P, fill=c); dh.polygon(P, fill=hh)
                    d.line([P[0], P[3]], fill=tuple(int(min(255, q*1.22)) for q in c), width=1)
    return np.asarray(im)/255., np.asarray(H)/255.
def parquet():
    a, h = wood(100, col(222, 184, 138), col(190, 144, 96), col(140, 98, 62), 1.1, .9, 3); a = a.transpose(1, 0, 2); h = h.T
    out = np.zeros_like(a); H = np.zeros((N, N)); r = np.random.default_rng(15); k = np.zeros((N, N)); t = N//8
    for j in range(8):
        off = int(r.integers(0, N)); sh = r.random(2); row = np.roll(a, (int(r.integers(0, N)), int(r.integers(0, N))), (0, 1))[:t]
        out[j*t:(j+1)*t] = row*(1-.09*sh[0]); dx = np.abs(((np.arange(N)-off+N/2) % N)-N/2); dy = np.minimum(np.arange(t), t-1-np.arange(t))
        k[j*t:(j+1)*t] = 1-ss(.4, 1.8, np.minimum(dx[None], dy[:, None]))
    return mix(out, col(84, 56, 36), k*.75), np.clip(1-k, 0, 1)
def leather():
    d, e, i = cells(61, 9000); k = ss(0, .22, e-d); return np.repeat((.80+.07*(k-.5)+.012*noise(62, 1.5, 2, 40))[..., None], 3, 2), k
LAYERS = [paint, plaster, marble, greytile, oak, slat, desk, moss, grid, ribbed, sport, tatami, fabric, concrete, granite, asphalt, paving, brick, grass, roof, foliage, parquet, leather]
def job(i):
    c, h = LAYERS[i](); c8 = (np.clip(c, 0, 1)*255+.5).astype('uint8'); h8 = (np.clip(h, 0, 1)*255+.5).astype('uint8')
    im = Image.fromarray(c8); q = {'paint': 60, 'plaster': 62, 'foliage': 72, 'grass': 70, 'asphalt': 70, 'granite': 70, 'fabric': 66}.get(LAYERS[i].__name__, 80)
    im.save(f'{OUT}/m{i:02d}.webp', quality=q, method=6)
    Image.fromarray(h8).resize((512, 512), Image.BOX).save(f'{OUT}/h{i:02d}.webp', quality=70, method=6)
    lin = np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4); return i, LAYERS[i].__name__, lin.reshape(-1, 3).mean(0), im.resize((256, 256), Image.BOX)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); W = Image.new('RGB', (8*260, 3*280), (30, 30, 30)); D = ImageDraw.Draw(W); avg = {}
    with ProcessPoolExecutor(4) as ex:
        for i, n, a, t in ex.map(job, range(len(LAYERS))):
            W.paste(t, (i % 8*260, i//8*280)); D.text((i % 8*260+4, i//8*280+260), f'{i} {n}', fill=(255, 255, 255)); avg[n] = (i, [round(float(v), 4) for v in a])
    if SHEET: W.save(SHEET)
    print(avg); print(sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT))//1024, 'KB')
