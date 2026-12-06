# bin_threads.py : same work split across threads (threading in the main process; shows what the GIL does here).
# Usage: python bin_threads.py <data.bin> <workers>
import math
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor

from benchutil import checksum, report
from binrange import merge, process_range


def main():
    file, workers = sys.argv[1], int(sys.argv[2])
    size = os.path.getsize(file)
    per = math.ceil(size / workers / 12) * 12
    ranges = [(file, w * per, min(size, (w + 1) * per)) for w in range(workers) if w * per < size]
    t0 = time.perf_counter()
    with ThreadPoolExecutor(max_workers=workers) as ex:
        parts = list(ex.map(lambda r: process_range(*r), ranges))
    ms = (time.perf_counter() - t0) * 1000
    acc, rows = {}, 0
    for p, r in parts:
        merge(acc, p)
        rows += r
    report("bin-threads", ms, rows, checksum(acc, rows), {"workers": workers})


if __name__ == "__main__":
    main()
