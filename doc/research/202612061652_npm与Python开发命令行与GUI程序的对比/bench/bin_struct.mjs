// bin_struct.mjs : single-threaded binary read using Buffer.readInt32LE / readFloatLE (Node's built-in binary access).
// Usage: node bin_struct.mjs <data.bin>
import { startRssSampler, report, checksum } from './benchutil.mjs';
import { processRange } from './binrange.mjs';

const file = process.argv[2];
const peak = startRssSampler();
const t0 = performance.now();
const { acc, rows } = processRange(file, 0, Infinity);
report('bin', performance.now() - t0, rows, checksum(acc, rows), peak());
