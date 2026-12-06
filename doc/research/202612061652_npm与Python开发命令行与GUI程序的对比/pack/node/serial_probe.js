// serial_probe.js : a Node program that uses a native add-on through an npm package (serialport).
// Used to check what happens when such a program is turned into a single executable application.
const { SerialPort } = require('serialport');

SerialPort.list()
  .then((ports) => { console.log(JSON.stringify({ ok: true, ports: ports.length })); })
  .catch((e) => { console.error(`ERR ${e.code || ''} ${e.message}`); process.exit(1); });
