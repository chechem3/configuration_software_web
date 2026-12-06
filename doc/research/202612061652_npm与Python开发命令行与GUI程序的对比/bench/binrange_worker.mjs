// binrange_worker.mjs : worker entry — aggregates one byte range and posts the (plain-object) result back.
import { parentPort, workerData } from 'node:worker_threads';
import { processRange } from './binrange.mjs';

const { acc, rows } = processRange(workerData.file, workerData.start, workerData.end);
parentPort.postMessage({ partial: [...acc], rows });
