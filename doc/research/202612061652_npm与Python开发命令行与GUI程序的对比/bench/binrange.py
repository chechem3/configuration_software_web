"""binrange.py : aggregate a byte range of data.bin (<int32 group, int32 tick, float32 value> records, 12 bytes each).

Shared by the single-threaded, multiprocessing and threading variants so all do identical work.
"""
import struct

REC = struct.Struct("<iif")
CH = 4 * 1024 * 1024 - (4 * 1024 * 1024) % 12  # whole records per read


def process_range(file, start, end):
    acc = {}
    rows = 0
    unpack = REC.iter_unpack
    with open(file, "rb") as f:
        f.seek(start)
        pos = start
        while pos < end:
            data = f.read(min(CH, end - pos))
            if not data:
                break
            pos += len(data)
            for g, _tick, v in unpack(data):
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
    return acc, rows


def merge(into, partial):
    for g, p in partial.items():
        s = into.get(g)
        if s is None:
            into[g] = list(p)
        else:
            s[0] += p[0]
            s[1] += p[1]
            if p[2] < s[2]:
                s[2] = p[2]
            if p[3] > s[3]:
                s[3] = p[3]
    return into
