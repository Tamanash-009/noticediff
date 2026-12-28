import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { NoticePage } from './types';

export const MAX_TXT_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

export interface ExtractionProgress {
  phase: 'reading' | 'parsing' | 'done';
  currentPage?: number;
  totalPages?: number;
  percent: number;
  message: string;
}

export interface ExtractionResult {
  sourceName: string;
  sourceKind: 'txt' | 'pdf';
  text: string;
  pages: NoticePage[];
  pageCount: number;
  warning?: string;
}

export class ExtractionError extends Error {
  readonly code:
    | 'UNSUPPORTED_TYPE'
    | 'FILE_TOO_LARGE'
    | 'EMPTY_FILE'
    | 'SCANNED_PDF'
    | 'ENCRYPTED_PDF'
    | 'CORRUPTED_FILE'
    | 'ABORTED'
    | 'UNKNOWN';

  constructor(code: ExtractionError['code'], message: string) {
    super(message);
    this.name = 'ExtractionError';
    this.code = code;
  }
}

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx).toLowerCase() : '';
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new ExtractionError('ABORTED', 'File processing was canceled.');
  }
}

function reconstructPageLines(items: Array<{ str?: string; transform?: number[]; hasEOL?: boolean }>): string {
  type Positioned = { str: string; x: number; y: number };
  const positioned: Positioned[] = [];

  for (const item of items) {
    if (typeof item.str !== 'string') continue;
    const text = item.str;
    if (!text.trim() && !item.hasEOL) continue;
    const x = Array.isArray(item.transform) ? item.transform[4] ?? 0 : 0;
    const y = Array.isArray(item.transform) ? item.transform[5] ?? 0 : 0;
    positioned.push({ str: text, x, y });
  }

  if (positioned.length === 0) return '';

  // Sort top-to-bottom (higher y first in PDF coordinates), then left-to-right (smaller x first)
  positioned.sort((a, b) => {
    const dy = b.y - a.y;
    if (Math.abs(dy) > 4) return dy;
    return a.x - b.x;
  });

  const lines: Positioned[][] = [];
  for (const token of positioned) {
    const lastLine = lines[lines.length - 1];
    if (!lastLine || Math.abs(lastLine[0].y - token.y) > 4) {
      lines.push([token]);
    } else {
      lastLine.push(token);
    }
  }

  return lines
    .map((line) =>
      line
        .sort((a, b) => a.x - b.x)
        .map((t) => t.str.trim())
        .filter(Boolean)
        .join(' ')
    )
    .filter(Boolean)
    .join('\n');
}

export async function extractNoticeFile(
  file: File,
  onProgress?: (progress: ExtractionProgress) => void,
  signal?: AbortSignal
): Promise<ExtractionResult> {
  throwIfAborted(signal);

  const ext = getFileExtension(file.name);
  const isPdf = file.type === 'application/pdf' || ext === '.pdf';
  const isTxt =
    file.type === 'text/plain' ||
    ext === '.txt' ||
    ext === '.md' ||
    ext === '.text';

  if (!isPdf && !isTxt) {
    throw new ExtractionError(
      'UNSUPPORTED_TYPE',
      `"${file.name}" is not a supported file type. Please upload a .txt or text-based .pdf file, or paste the notice text directly.`
    );
  }

  if (file.size === 0) {
    throw new ExtractionError(
      'EMPTY_FILE',
      `"${file.name}" is empty (0 bytes). Paste the notice text or select another file.`
    );
  }

  if (isTxt) {
    if (file.size > MAX_TXT_BYTES) {
      throw new ExtractionError(
        'FILE_TOO_LARGE',
        `"${file.name}" exceeds the 2 MB text file limit. Trim the file or paste the relevant sections.`
      );
    }

    onProgress?.({ phase: 'reading', percent: 35, message: 'Reading text file locally…' });
    const rawText = await file.text();
    throwIfAborted(signal);

    if (!rawText.trim()) {
      throw new ExtractionError(
        'EMPTY_FILE',
        `"${file.name}" contains only blank whitespace. Paste the notice text or choose another file.`
      );
    }

    const pages: NoticePage[] = rawText.includes('\f')
      ? rawText
          .split('\f')
          .map((t, i) => ({ pageNumber: i + 1, text: t.trim() }))
          .filter((p) => p.text.length > 0)
      : [{ pageNumber: 1, text: rawText.trim() }];

    onProgress?.({
      phase: 'done',
      currentPage: pages.length,
      totalPages: pages.length,
      percent: 100,
      message: `Loaded ${pages.length} page${pages.length === 1 ? '' : 's'}.`,
    });

    return {
      sourceName: file.name,
      sourceKind: 'txt',
      text: pages.length > 1
        ? pages.map((p) => `[Page ${p.pageNumber}]\n${p.text}`).join('\n\n')
        : pages[0].text,
      pages,
      pageCount: pages.length,
    };
  }

  // PDF extraction via bundled local PDF.js worker (no external CDN calls)
  if (file.size > MAX_PDF_BYTES) {
    throw new ExtractionError(
      'FILE_TOO_LARGE',
      `"${file.name}" exceeds the 10 MB PDF limit. Try exporting a smaller text-based PDF or pasting the text directly.`
    );
  }

  onProgress?.({ phase: 'reading', percent: 10, message: 'Reading PDF bytes locally…' });
  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    throw new ExtractionError(
      'CORRUPTED_FILE',
      `Could not read "${file.name}". The file may be unavailable or corrupted.`
    );
  }
  throwIfAborted(signal);

  // Quick PDF magic header sanity check
  const headerBytes = new Uint8Array(buffer.slice(0, Math.min(8, buffer.byteLength)));
  const headerStr = Array.from(headerBytes)
    .map((b) => String.fromCharCode(b))
    .join('');
  if (!headerStr.includes('%PDF')) {
    throw new ExtractionError(
      'CORRUPTED_FILE',
      `"${file.name}" does not appear to be a valid PDF document. Try pasting the notice text directly.`
    );
  }

  let loadingTask: import('pdfjs-dist').PDFDocumentLoadingTask | null = null;
  let pdfDoc: import('pdfjs-dist').PDFDocumentProxy | null = null;
  try {
    onProgress?.({ phase: 'parsing', percent: 20, message: 'Starting local PDF reader…' });
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

    throwIfAborted(signal);

    loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
    });

    const onAbort = () => {
      loadingTask?.destroy().catch(() => {});
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      pdfDoc = await loadingTask.promise;
    } finally {
      signal?.removeEventListener('abort', onAbort);
    }

    throwIfAborted(signal);

    const totalPages = pdfDoc.numPages;
    if (totalPages === 0) {
      throw new ExtractionError('EMPTY_FILE', `"${file.name}" has 0 pages.`);
    }

    const MAX_EXTRACTED_CHARS = 250_000;
    const pages: NoticePage[] = [];
    let totalCharacters = 0;
    let truncatedBySize = false;

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      throwIfAborted(signal);
      const pct = Math.round(25 + (pageNum / totalPages) * 70);
      onProgress?.({
        phase: 'parsing',
        currentPage: pageNum,
        totalPages,
        percent: pct,
        message: `Extracting page ${pageNum} of ${totalPages}…`,
      });

      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageText = reconstructPageLines(
        textContent.items as Array<{ str?: string; transform?: number[]; hasEOL?: boolean }>
      );

      const pageChars = pageText.replace(/\s+/g, '').length;
      totalCharacters += pageChars;
      if (totalCharacters > MAX_EXTRACTED_CHARS) {
        truncatedBySize = true;
        page.cleanup();
        break;
      }
      if (pageText.trim()) {
        pages.push({ pageNumber: pageNum, text: pageText });
      }
      page.cleanup();
    }

    if (totalCharacters < 12) {
      throw new ExtractionError(
        'SCANNED_PDF',
        `"${file.name}" (${totalPages} page${totalPages === 1 ? '' : 's'}) appears to be a scanned or image-only PDF with no selectable text. NoticeDiff does not run OCR — please copy text from another reader or paste the notice manually below.`
      );
    }

    const combinedText =
      totalPages > 1
        ? pages.map((p) => `[Page ${p.pageNumber}]\n${p.text}`).join('\n\n')
        : pages[0]?.text ?? '';

    const blankPages = totalPages - pages.length;
    const warningParts: string[] = [];
    if (truncatedBySize) {
      warningParts.push(
        `Stopped after page ${pages.length} of ${totalPages} because extracted text exceeded 250,000 characters. Split large PDFs by section for full coverage.`
      );
    } else if (blankPages > 0) {
      warningParts.push(
        `${blankPages} of ${totalPages} page${totalPages === 1 ? '' : 's'} had no selectable text (may be blank or scanned images). Verify missing pages manually.`
      );
    }
    const warning = warningParts.length > 0 ? warningParts.join(' ') : undefined;

    onProgress?.({
      phase: 'done',
      currentPage: totalPages,
      totalPages,
      percent: 100,
      message: `Extracted ${totalPages} page${totalPages === 1 ? '' : 's'} locally.`,
    });

    return {
      sourceName: file.name,
      sourceKind: 'pdf',
      text: combinedText,
      pages,
      pageCount: totalPages,
      warning,
    };
  } catch (err) {
    if (err instanceof ExtractionError) throw err;
    if (signal?.aborted) {
      throw new ExtractionError('ABORTED', 'PDF extraction was canceled.');
    }
    const name = err instanceof Error ? err.name : '';
    const msg = err instanceof Error ? err.message : String(err);

    if (/password/i.test(name) || /password|encrypted/i.test(msg)) {
      throw new ExtractionError(
        'ENCRYPTED_PDF',
        `"${file.name}" is password-protected. Unlock it locally or paste the notice text directly.`
      );
    }

    if (/InvalidPDFException|FormatError|MissingPDFException/i.test(name) || /invalid pdf/i.test(msg)) {
      throw new ExtractionError(
        'CORRUPTED_FILE',
        `"${file.name}" could not be parsed because the PDF structure appears corrupted. Paste the notice text manually instead.`
      );
    }

    throw new ExtractionError(
      'UNKNOWN',
      `Failed to extract text from "${file.name}". If you are offline before the PDF worker finished caching, paste the text manually or reconnect once.`
    );
  } finally {
    if (loadingTask) {
      await loadingTask.destroy().catch(() => {});
    }
  }
}
