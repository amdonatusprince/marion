import { extractText, getDocumentProxy } from 'unpdf';

export const MAX_BYTES = 25 * 1024 * 1024;
export const MAX_PAGES = 320;
/** About 400,000 tokens, well inside what Gemini can read at once. */
export const MAX_CHARS = 1_000_000;

/** A problem the person uploading can understand and fix. */
export class ReportError extends Error {}

/** Reads the text of each page. The position in the list is the PDF page number, less one. */
export async function readPdf(bytes: Uint8Array): Promise<string[]> {
  if (bytes.byteLength > MAX_BYTES) throw new ReportError('This file is larger than 25 MB.');
  if (new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).indexOf('%PDF-') < 0) throw new ReportError('This file is not a PDF.');
  let pages: string[];
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes), { isEvalSupported: false } as any);
    if (pdf.numPages > MAX_PAGES) throw new ReportError(`This report has ${pdf.numPages} pages. The limit is ${MAX_PAGES}.`);
    pages = (await extractText(pdf, { mergePages: false })).text;
  } catch (e) {
    if (e instanceof ReportError) throw e;
    throw new ReportError('This PDF could not be opened. It may be damaged or locked with a password.');
  }
  const length = pages.reduce((n, p) => n + p.length, 0);
  if (length < 4000 || length / pages.length < 200) throw new ReportError('This PDF has little or no readable text. Scanned pages need text recognition first.');
  if (length > MAX_CHARS) throw new ReportError('This report is too long to read in one go.');
  return pages;
}

/** The report as Gemini sees it, with page markers it can cite. */
export function asInput(pages: string[]): string {
  const body = pages.map((p, i) => (p.trim() ? `[[PAGE ${i + 1}]]\n${p.replaceAll('[[PAGE', '[PAGE')}` : '')).filter(Boolean).join('\n');
  return `<report>\n${body.replaceAll('</report>', '')}\n</report>`;
}

/** Reads a web page that marks its original page numbers as [ 82 ], as NASA's history pages do. */
export function readMarkedHtml(html: string): string[] {
  const entities: Record<string, string> = { nbsp: ' ', amp: '&', quot: '"', lt: '<', gt: '>', '#39': "'", rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', mdash: '—', ndash: '–' };
  const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&([a-z#0-9]+);/gi, (_, e) => entities[e] ?? ' ').replace(/\s+/g, ' ');
  const parts = text.split(/\[\s?(\d{1,3})\s?\]/);
  const pages: string[] = [];
  for (let i = 1; i < parts.length; i += 2) pages[Number(parts[i]) - 1] = `${pages[Number(parts[i]) - 1] ?? ''}${parts[i + 1]}`;
  return Array.from(pages, (p) => p ?? '');
}
