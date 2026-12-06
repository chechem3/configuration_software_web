// hid.mjs : enumerate HID devices with the npm `node-hid` package (bundles hidapi through prebuild).
// Prints one JSON document: package version, runtime, device count and the first 15 devices (VID/PID only).
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { devicesAsync } = await import('node-hid');
const list = await devicesAsync();
console.log(JSON.stringify({
  nodeHid: require('node-hid/package.json').version,
  node: process.version,
  count: list.length,
  devices: list.slice(0, 15).map((d) => ({ vid: d.vendorId, pid: d.productId, usagePage: d.usagePage, usage: d.usage })),
}, null, 2));
