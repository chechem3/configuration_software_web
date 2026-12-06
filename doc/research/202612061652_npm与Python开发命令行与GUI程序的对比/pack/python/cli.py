#!/usr/bin/env python3
"""sumcsv CLI, Python edition. Standard library only (argparse + csv), so it has no third-party dependencies.

usage: sumcsv.py <file.csv> [--group N] [--value N]
"""
import argparse
import csv
import json
import sys


def main() -> int:
    parser = argparse.ArgumentParser(prog="sumcsv", description="Group a CSV file by one column and summarise another.")
    parser.add_argument("file", help="CSV file to read")
    parser.add_argument("--group", type=int, default=1, help="group column index")
    parser.add_argument("--value", type=int, default=2, help="value column index")
    args = parser.parse_args()
    acc = {}
    rows = 0
    with open(args.file, newline="") as f:
        reader = csv.reader(f)
        next(reader, None)
        for cols in reader:
            g = cols[args.group]
            v = float(cols[args.value])
            rows += 1
            s = acc.get(g)
            if s is None:
                acc[g] = [1, v, v, v]
            else:
                s[0] += 1
                s[1] += v
                if v < s[2]:
                    s[2] = v
                if v > s[3]:
                    s[3] = v
    groups = [
        {"group": g, "count": s[0], "sum": round(s[1], 3), "min": s[2], "max": s[3], "avg": round(s[1] / s[0], 3)}
        for g, s in sorted(acc.items())
    ]
    print(json.dumps({"file": args.file, "rows": rows, "groups": groups, "runtime": sys.version.split()[0]}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
