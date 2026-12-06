# bin_pool.py : same work split across processes (multiprocessing.Pool; Windows uses the "spawn" start method).
# Usage: python bin_pool.py <data.bin> <workers>
import math
import multiprocessing
import os
import sys
import time

from benchutil import checksum, peak_mb, report
from binrange import merge, process_range


def job(file, start, end):
    """Pool worker: same work as process_range, plus the worker's own peak memory (reported back to the parent)."""
    acc, rows = process_range(file, start, end)
    return acc, rows, peak_mb()


def main():
    file, workers = sys.argv[1], int(sys.argv[2])
    size = os.path.getsize(file)
    per = math.ceil(size / workers / 12) * 12
    ranges = [(file, w * per, min(size, (w + 1) * per)) for w in range(workers) if w * per < size]
    t0 = time.perf_counter()
    with multiprocessing.Pool(workers) as pool:
        parts = pool.starmap(job, ranges)
    ms = (time.perf_counter() - t0) * 1000
    acc, rows, peaks = {}, 0, []
    for p, r, pk in parts:
        merge(acc, p)
        rows += r
        peaks.append(pk)
    report("bin-par", ms, rows, checksum(acc, rows),
           {"workers": workers, "startMethod": multiprocessing.get_start_method(),
            "peakMBMain": round(peak_mb()), "workerPeakMBMax": round(max(peaks)), "workerPeakMBSum": round(sum(peaks))})


if __name__ == "__main__":
    main()
