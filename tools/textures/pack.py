"""PNG art sheets -> WebP for the site, plus previews on grey for checking."""
import sys, glob, os
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
src, dst = sys.argv[1:3]
def go(f):
    n = os.path.basename(f)[:-4]; i = Image.open(f).convert('RGBA'); o = f'{dst}/{n}.webp'; i.save(o, quality=82, method=4, alpha_quality=85)
    bg = Image.new('RGB', i.size, (90, 90, 96)); bg.paste(i, (0, 0), i); bg.resize((1400, 1400), Image.LANCZOS).save(f'{src}/v_{n}.png'); return n, os.path.getsize(o)//1024
with ProcessPoolExecutor(4) as ex: print(list(ex.map(go, sorted(glob.glob(src+'/a[0-9].png')))))
