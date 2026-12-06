# bin_numpy.py : the "just use numpy" way (typed fromfile + bincount / grouped min-max).
# Usage: python bin_numpy.py <data.bin>
import sys

import numpy as np

from benchutil import Timer, report

with Timer() as t:
    rec = np.fromfile(sys.argv[1], dtype=np.dtype([("g", "<i4"), ("tick", "<i4"), ("v", "<f4")]))
    g, v = rec["g"], rec["v"].astype(np.float64)
    cnt = np.bincount(g)
    total = np.bincount(g, weights=v)
    lo = np.full(g.max() + 1, np.inf)
    hi = np.full(g.max() + 1, -np.inf)
    np.minimum.at(lo, g, v)
    np.maximum.at(hi, g, v)
rows = int(len(rec))
check = f"{rows}|{total.sum():.3f}|{lo.sum():.3f}|{hi.sum():.3f}|{rows}"
report("bin", t.ms, rows, check, {"numpy": np.__version__})
