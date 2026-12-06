// probe_usb.mjs : enumerate USB devices with the npm `usb` package (bundles libusb through a per-platform optional package).
// Prints one JSON document: package version, runtime, device count and the first 15 devices (VID/PID only).
// usb 3.3.1 has no getDeviceList(); listing is the async usb.getDevices() on the usb object of the main import
// (WebUSB-style: system devices such as HID or hubs are filtered out, so the list is shorter than a raw libusb listing).
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { usb } = await import('usb');
const list = await usb.getDevices();
console.log(JSON.stringify({
  usb: require('usb/package.json').version,
  node: process.version,
  count: list.length,
  devices: list.slice(0, 15).map((d) => ({ vid: d.vendorId, pid: d.productId, bus: d.bus, address: d.address, product: d.productName })),
}, null, 2));
