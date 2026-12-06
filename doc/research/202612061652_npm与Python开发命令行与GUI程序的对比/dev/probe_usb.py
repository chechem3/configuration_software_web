#!/usr/bin/env python3
"""probe_usb.py : enumerate USB devices with pyusb (third-party, pure-Python; needs a libusb backend library).

Prints one JSON document: package version, runtime, backend found or not, device count and the first 15 devices.
A missing backend is reported in the document instead of crashing, because "no backend" is the interesting result.

usage: probe_usb.py                 let pyusb discover a backend by itself
       probe_usb.py --libusb-pkg    hand pyusb the libusb-1.0 DLL that ships inside the PyPI `libusb` package
"""
import importlib.metadata
import json
import platform
import sys

import usb.core


def backend_for(mode):
    if mode != "--libusb-pkg":
        return None  # default discovery
    import usb.backend.libusb1
    from libusb._platform import DLL_PATH

    return usb.backend.libusb1.get_backend(find_library=lambda _name: str(DLL_PATH))


def main() -> int:
    mode = sys.argv[1] if len(sys.argv) > 1 else ""
    out = {"pyusb": importlib.metadata.version("pyusb"), "python": platform.python_version(), "mode": mode or "default discovery"}
    devices = []
    try:
        devices = list(usb.core.find(find_all=True, backend=backend_for(mode)))
    except usb.core.NoBackendError as e:
        out["error"] = f"NoBackendError: {e}"
    except Exception as e:  # report anything else instead of crashing; the point is to see what the library does
        out["error"] = f"{type(e).__name__}: {e}"
    out["count"] = len(devices)
    out["devices"] = [
        {"vid": f"{d.idVendor:04x}", "pid": f"{d.idProduct:04x}", "bus": d.bus, "address": d.address}
        for d in devices[:15]
    ]
    print(json.dumps(out, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
