"""Compare two same-size RGB frames. No alignment, masking or resizing."""
import json
import sys
import numpy as np
from PIL import Image

a, b = [np.asarray(Image.open(p).convert('RGB'),dtype=np.int16) for p in sys.argv[1:3]]
if a.shape != b.shape or a.shape != (540,960,3):
    raise SystemExit(f'Expected two 960x540 views, received {a.shape} and {b.shape}')
delta = np.abs(a-b)
tiles = delta.reshape(6,90,10,96,3).mean(axis=(1,3,4))
result = dict(exact=bool(not delta.any()), meanAbsoluteError=float(delta.mean()),
              worstTileMean=float(tiles.max()), fractionAbove32=float((delta.max(axis=2)>32).mean()))
# Allow screenshot compression and differences in rasterization. Also check
# local errors so a small missing object is harder to hide in the global mean.
ok = delta.mean() <= 4 and tiles.max() <= 12 and result['fractionAbove32'] <= .03
print(json.dumps(dict(**result, visualMatch=bool(ok)),indent=2))
if len(sys.argv)>3:
    Image.fromarray(np.minimum(delta*4,255).astype('uint8')).save(sys.argv[3])
sys.exit(0 if ok else 1)
