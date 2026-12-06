#!/usr/bin/env python3
"""ports.py : list serial ports with pyserial (third-party, pure-Python dependency).

Prints one JSON document: package version, runtime, and the ports pyserial can see.
"""
import json
import platform
import sys

import serial
import serial.tools.list_ports


def main() -> int:
    ports = [
        {"path": p.device, "manufacturer": p.manufacturer, "serialNumber": p.serial_number,
         "pnpId": None, "vendorId": f"{p.vid:04x}" if p.vid else None, "productId": f"{p.pid:04x}" if p.pid else None}
        for p in serial.tools.list_ports.comports()
    ]
    print(json.dumps({"pyserial": serial.__version__, "python": platform.python_version(), "ports": ports}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
