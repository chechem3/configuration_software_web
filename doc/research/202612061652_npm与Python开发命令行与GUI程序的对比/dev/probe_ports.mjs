// ports.mjs : list serial ports with the npm `serialport` package.
// Prints one JSON document: package version, runtime, and the ports the package can see.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { SerialPort } = await import('serialport');
const ports = await SerialPort.list();
console.log(JSON.stringify({
  serialport: require('serialport/package.json').version,
  node: process.version,
  ports: ports.map((p) => ({ path: p.path, manufacturer: p.manufacturer, serialNumber: p.serialNumber, pnpId: p.pnpId, vendorId: p.vendorId, productId: p.productId })),
}, null, 2));
