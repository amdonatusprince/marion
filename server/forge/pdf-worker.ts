import { parentPort, workerData } from 'node:worker_threads';
import { ReportError, readPdf } from './pages.ts';

// PDFs come from strangers, so they are opened in a separate thread that can be stopped.
try { parentPort!.postMessage({ pages: await readPdf(workerData as Uint8Array) }); }
catch (e) { parentPort!.postMessage({ error: e instanceof ReportError ? e.message : 'This PDF could not be opened. It may be damaged or locked with a password.' }); }
