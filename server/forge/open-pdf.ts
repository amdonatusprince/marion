import { Worker } from 'node:worker_threads';
import { ReportError } from './pages.ts';

/** Opens a PDF in its own thread, with a limit on memory and time, so a hostile file can't stall the server. */
export function openPdf(bytes: Uint8Array, limit = 45_000): Promise<string[]> {
  return new Promise((done, fail) => {
    const worker = new Worker(new URL('./pdf-worker.ts', import.meta.url), { workerData: bytes, resourceLimits: { maxOldGenerationSizeMb: 384 }, stdout: true, stderr: true });
    const end = (act: () => void) => { clearTimeout(timer); void worker.terminate(); act(); };
    const timer = setTimeout(() => end(() => fail(new ReportError('This PDF took too long to open.'))), limit);
    worker.once('message', (m: { pages?: string[]; error?: string }) => end(() => (m.pages ? done(m.pages) : fail(new ReportError(m.error!)))));
    worker.once('error', () => end(() => fail(new ReportError('This PDF could not be opened. It may be damaged or too complex.'))));
    worker.once('exit', () => end(() => fail(new ReportError('This PDF could not be opened.'))));
  });
}
