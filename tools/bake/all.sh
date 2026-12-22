#!/bin/sh
# Rebuild all baked light: tools/bake/all.sh <work dir> <samples> [storeys]
set -e; here=$(cd "$(dirname "$0")" && pwd); root=$here/../..; mkdir -p "$1"
[ "$1/bake" -nt "$here/bake.cpp" ] || g++ -O3 -march=native -ffast-math -std=c++17 "$here/bake.cpp" -o "$1/bake" -lembree4 -lpthread
node "$here/export.mjs" "$1"
python3 -c "
import sys, numpy as np; from PIL import Image
np.concatenate([np.asarray(Image.open(f'$root/site/tex/a{i}.webp').convert('RGB').resize((512, 512), Image.BOX)).reshape(-1) for i in range(6)]).astype('u1').tofile('$1/art.u8')"
"$1/bake" "$1" "$2" "${3:-b1234x}"
python3 "$here/finish.py" "$1" "$root/site/lm"
