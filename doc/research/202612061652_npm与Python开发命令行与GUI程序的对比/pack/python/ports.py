#!/usr/bin/env python3
"""ports.py : list serial ports with pyserial (third-party, pure-Python dependency).

usage: ports.py        prints one JSON document: the serial ports pyserial can see.
"""
import json
import sys

import serial
import serial.tools.list_ports


def main() -> int:
    ports = [
        {"port": p.device, "desc": p.description, "hwid": p.hwid, "vid": p.vid, "pid": p.pid}
        for p in serial.tools.list_ports.comports()
    ]
    print(json.dumps({"pyserial": serial.__version__, "python": sys.version.split()[0], "ports": ports}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
