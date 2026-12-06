# json_load.py : json.load the whole file, then aggregate in a loop.
# Usage: python json_load.py <data.json>
import json
import sys

from benchutil import Timer, checksum, report

acc = {}
with Timer() as t:
    with open(sys.argv[1], encoding="utf-8") as f:
        data = json.load(f)
    for o in data:
        g, v = o["group"], o["value"]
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
rows = len(data)
report("json", t.ms, rows, checksum(acc, rows))
