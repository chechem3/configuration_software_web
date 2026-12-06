# csv_reader.py : the idiomatic standard-library way (csv.reader, C-accelerated).
# Usage: python csv_reader.py <data.csv>
import csv
import sys

from benchutil import Timer, checksum, report

acc = {}
rows = 0
with Timer() as t:
    with open(sys.argv[1], newline="") as f:
        r = csv.reader(f)
        next(r)
        for _id, g, v, _ts in r:
            v = float(v)
            rows += 1
            s = acc.get(g)
            if s is None:
                acc[g] = [1, v, v, v]
            else:
                s[0] += 1
                s[1] += v
                if v < s[2]:
                    s[2] = v
                elif v > s[3]:
                    s[3] = v
report("csv", t.ms, rows, checksum(acc, rows))
