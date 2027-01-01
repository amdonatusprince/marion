import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { safeError } from '../gemini.ts';
import { forge } from './forge.ts';
import { readMarkedHtml, readPdf } from './pages.ts';

// Usage: npm run scenarios -- <report.pdf> <id> <official url> [output folder]
const [file, id, url, out = '.data/drafts'] = process.argv.slice(2);
if (!file || !id || !url) {
  console.error('Usage: npm run scenarios -- <report.pdf> <id> <official url> [output folder]');
  process.exit(1);
}
const began = Date.now();
const at = () => `${Math.round((Date.now() - began) / 1000)}s`.padStart(5);
try {
  const pages = file.endsWith('.html') ? readMarkedHtml(readFileSync(file, 'utf8')) : await readPdf(new Uint8Array(readFileSync(file)));
  const result = await forge(pages, { url, id }, (step, note) => console.log(at(), id, step, '-', note));
  if (!result.ok) {
    console.log(at(), id, 'DECLINED:', result.why, result.missing);
    process.exit(2);
  }
  mkdirSync(out, { recursive: true });
  writeFileSync(`${out}/${id}.json`, JSON.stringify(result.scenario, null, 2));
  console.log(at(), id, 'DONE', basename(file), `facts ${result.scenario.facts.length}, orders ${result.scenario.orders.length}, view ${result.scenario.scene.view}`);
  for (const n of result.notes) console.log('      note:', n);
} catch (e) {
  console.error(at(), id, 'FAILED', safeError(e));
  process.exit(1);
}
