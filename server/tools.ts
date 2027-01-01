import { readFileSync } from 'node:fs';
import { forge } from './forge/forge.ts';
import { openPdf } from './forge/open-pdf.ts';
import { Reports, reportRoutes, type Tools } from './reports.ts';

let sample: { url: string; pages: string[] } | null = null;
export const tools: Tools = { forge, open: openPdf, sample: () => (sample ??= JSON.parse(readFileSync('samples/dow.json', 'utf8'))) };
export const uploads = () => reportRoutes(new Reports(tools), tools);
