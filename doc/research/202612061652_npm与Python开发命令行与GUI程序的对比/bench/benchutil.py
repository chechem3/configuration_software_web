"""benchutil.py : shared helpers for the Python side of the benchmark.

peak_mb() reports the process peak working set (Windows: GetProcessMemoryInfo, elsewhere: ru_maxrss).
report() prints one machine-readable RESULT line that run_all.mjs parses.
checksum() builds the same string as benchutil.mjs so results can be compared across runtimes.
"""
import ctypes
import json
import sys
import time


class _PMC(ctypes.Structure):
    _fields_ = [("cb", ctypes.c_ulong), ("PageFaultCount", ctypes.c_ulong),
                ("PeakWorkingSetSize", ctypes.c_size_t), ("WorkingSetSize", ctypes.c_size_t),
                ("QuotaPeakPagedPoolUsage", ctypes.c_size_t), ("QuotaPagedPoolUsage", ctypes.c_size_t),
                ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t), ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                ("PagefileUsage", ctypes.c_size_t), ("PeakPagefileUsage", ctypes.c_size_t)]


def peak_mb():
    if sys.platform == "win32":
        # Explicit argtypes/restype: without them the 64-bit HANDLE is truncated and the call silently fails.
        kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        psapi = ctypes.WinDLL("psapi", use_last_error=True)
        kernel32.GetCurrentProcess.restype = ctypes.c_void_p
        psapi.GetProcessMemoryInfo.argtypes = [ctypes.c_void_p, ctypes.POINTER(_PMC), ctypes.c_ulong]
        psapi.GetProcessMemoryInfo.restype = ctypes.c_int
        c = _PMC()
        c.cb = ctypes.sizeof(_PMC)
        psapi.GetProcessMemoryInfo(kernel32.GetCurrentProcess(), ctypes.byref(c), c.cb)
        return c.PeakWorkingSetSize / 1048576
    import resource
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024


def report(workload, ms, rows, check, extra=None):
    out = {"workload": workload, "ms": round(ms), "rows": rows, "check": check, "peakMB": round(peak_mb())}
    if extra:
        out.update(extra)
    sys.stdout.write("RESULT " + json.dumps(out) + "\n")


def checksum(acc, rows):
    cnt = sum(s[0] for s in acc.values())
    total = sum(s[1] for s in acc.values())
    lo = sum(s[2] for s in acc.values())
    hi = sum(s[3] for s in acc.values())
    return f"{cnt}|{total:.3f}|{lo:.3f}|{hi:.3f}|{rows}"


class Timer:
    def __enter__(self):
        self.t0 = time.perf_counter()
        return self

    def __exit__(self, *exc):
        self.ms = (time.perf_counter() - self.t0) * 1000
