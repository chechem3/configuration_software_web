#!/usr/bin/env python3
"""hid.py : enumerate HID devices with the PyPI `hidapi` package (trezor/cython-hidapi; import name `hid`; ships compiled wheels).

Prints one JSON document: package version, runtime, device count and the first 15 devices (VID/PID only).
"""
import importlib.metadata
import json
import platform
import sys

import hid


def main() -> int:
    devices = hid.enumerate()
    out = {
        "hidapi": importlib.metadata.version("hidapi"),
        "python": platform.python_version(),
        "count": len(devices),
        "devices": [
            {"vid": f"{d['vendor_id']:04x}", "pid": f"{d['product_id']:04x}", "usagePage": d.get("usage_page"), "usage": d.get("usage")}
            for d in devices[:15]
        ],
    }
    print(json.dumps(out, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
