# bin_struct.py : single-threaded binary read with the standard library (struct.iter_unpack over 4 MiB chunks).
# Usage: python bin_struct.py <data.bin>
import sys

from benchutil import Timer, checksum, report
from binrange import process_range

with Timer() as t:
    acc, rows = process_range(sys.argv[1], 0, float("inf"))
report("bin", t.ms, rows, checksum(acc, rows))
