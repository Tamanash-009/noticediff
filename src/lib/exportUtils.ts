import type { ComparisonResult, DiffItem } from './types.ts';

function typeLabel(type: DiffItem['type']): string {
  switch (type) {
    case 'correction':
      return 'Correction (source-stated)';
    case 'modified':
      return 'Modified (version diff)';
    case 'added':
      return 'Added';
    case 'removed':
      return 'Removed';
    case 'preserved':
      return 'Preserved (unchanged)';
    case 'unchanged':
      return 'Unchanged';
    case 'needs_review':
      return 'Needs review';
  }
}

/**
 * RFC-4180 CSV cell escaping with spreadsheet formula-injection neutralization
 * (handles =, +, -, @, tab, CR, including when preceded by leading whitespace).
 */
export function escapeCsvCell(value: string): string {
  const normalized = value.replace(/\r?\n/g, ' ').trim();
  const neutralized = /^[ \t]*[=+\-@\t\r]/.test(normalized) ? `'${normalized}` : normalized;
  if (/[",]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function formatSummaryAsText(result: ComparisonResult): string {
  const lines: string[] = [];
  lines.push('NoticeDiff Reconciliation Summary');
  lines.push('=================================');
  lines.push(`Notice A (older): ${result.noticeAName} (${result.noticeAPageCount} page${result.noticeAPageCount === 1 ? '' : 's'})`);
  lines.push(`Notice B (newer): ${result.noticeBName} (${result.noticeBPageCount} page${result.noticeBPageCount === 1 ? '' : 's'})`);
  lines.push(`Comparison mode: ${result.modeLabel}`);
  lines.push(result.modeDescription);
  lines.push('');
  lines.push(
    `Counts: ${result.summary.corrections} correction(s), ${result.summary.modified} modified, ${result.summary.added} added, ${result.summary.removed} removed, ${result.summary.needsReview} needs review, ${result.summary.preserved} preserved, ${result.summary.unchanged} unchanged.`
  );
  lines.push('');

  if (result.warnings.length > 0) {
    lines.push('Warnings:');
    for (const w of result.warnings) {
      lines.push(`- ${w}`);
    }
    lines.push('');
  }

  for (const item of result.items) {
    lines.push(`[${typeLabel(item.type)}] ${item.title}`);
    lines.push(`  Summary: ${item.summary}`);
    if (item.fieldDiffs.length > 0) {
      for (const fd of item.fieldDiffs) {
        if (fd.status === 'changed') {
          lines.push(`  Field ${fd.label}: ${fd.before} -> ${fd.after}`);
        } else if (fd.status === 'unchanged') {
          lines.push(`  Field ${fd.label}: ${fd.before} (unchanged)`);
        } else if (fd.status === 'added') {
          lines.push(`  Field ${fd.label}: added ${fd.after}`);
        } else if (fd.status === 'removed') {
          lines.push(`  Field ${fd.label}: removed ${fd.before}`);
        }
      }
    }
    if (item.candidateEvidencesA && item.candidateEvidencesA.length > 1) {
      lines.push(`  Pending Notice A candidates (${item.candidateEvidencesA.length} — not confirmed preserved):`);
      for (const cand of item.candidateEvidencesA) {
        const pageLabel = cand.pageNumber ? `p. ${cand.pageNumber}` : 'p. —';
        lines.push(`    - (${pageLabel}): "${cand.text}"`);
      }
    } else if (item.evidenceA) {
      const pageLabel = item.evidenceA.pageNumber ? `p. ${item.evidenceA.pageNumber}` : 'p. —';
      lines.push(`  Notice A (${pageLabel}): "${item.evidenceA.text}"`);
    }
    if (item.evidenceB) {
      const pageLabel = item.evidenceB.pageNumber ? `p. ${item.evidenceB.pageNumber}` : 'p. —';
      lines.push(`  Notice B (${pageLabel}): "${item.evidenceB.text}"`);
    }
    if (item.ambiguityNote) {
      lines.push(`  Review note: ${item.ambiguityNote}`);
    }
    lines.push(`  Why: ${item.rationale}`);
    lines.push('');
  }

  lines.push('Generated locally in your browser by NoticeDiff (no data uploaded).');
  return lines.join('\n');
}

export function formatResultAsCsv(result: ComparisonResult): string {
  const headers = [
    'Status',
    'Origin',
    'Category',
    'Title',
    'Summary',
    'Field Changes',
    'Notice A Page',
    'Notice A Excerpt',
    'Notice B Page',
    'Notice B Excerpt',
    'Rationale',
  ];

  const rows = [headers.map(escapeCsvCell).join(',')];

  for (const item of result.items) {
    const fieldChangeText = item.fieldDiffs
      .map((fd) => {
        if (fd.status === 'changed') return `${fd.label}: ${fd.before} -> ${fd.after}`;
        if (fd.status === 'unchanged') return `${fd.label}: ${fd.before} (unchanged)`;
        if (fd.status === 'added') return `${fd.label}: +${fd.after}`;
        if (fd.status === 'removed') return `${fd.label}: -${fd.before}`;
        return '';
      })
      .filter(Boolean)
      .join('; ');

    const aPage =
      item.candidateEvidencesA && item.candidateEvidencesA.length > 1
        ? item.candidateEvidencesA.map((c) => c.pageNumber ?? '?').join(' / ')
        : item.evidenceA?.pageNumber
          ? String(item.evidenceA.pageNumber)
          : '';

    const aExcerpt =
      item.candidateEvidencesA && item.candidateEvidencesA.length > 1
        ? item.candidateEvidencesA.map((c) => `[p.${c.pageNumber ?? '?'}] ${c.text}`).join(' | ')
        : item.evidenceA?.text ?? '';

    rows.push(
      [
        typeLabel(item.type),
        item.origin,
        item.category,
        item.title,
        item.summary,
        fieldChangeText,
        aPage,
        aExcerpt,
        item.evidenceB?.pageNumber ? String(item.evidenceB.pageNumber) : '',
        item.evidenceB?.text ?? '',
        item.ambiguityNote ? `${item.rationale} ${item.ambiguityNote}` : item.rationale,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return rows.join('\r\n');
}

export interface DownloadResult {
  ok: boolean;
  inEmbeddedFrame: boolean;
  message: string;
}

export function isRunningInIframe(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType: string
): DownloadResult {
  const inEmbeddedFrame = isRunningInIframe();

  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
    return {
      ok: false,
      inEmbeddedFrame,
      message: 'Direct file download is not available in this environment. Use the copy/preview panel instead.',
    };
  }

  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);

    if (inEmbeddedFrame) {
      return {
        ok: true,
        inEmbeddedFrame: true,
        message: `Download of ${filename} was triggered, though embedded previews may block file saves. Use the preview below to copy the exact content if no file appeared.`,
      };
    }

    return {
      ok: true,
      inEmbeddedFrame: false,
      message: `Prepared ${filename} (${blob.size.toLocaleString()} bytes) for download.`,
    };
  } catch {
    return {
      ok: false,
      inEmbeddedFrame,
      message: `Could not trigger automatic download for ${filename}. Use the copy/preview panel below.`,
    };
  }
}

/**
 * Copy text using Clipboard API with textarea + execCommand fallback for
 * restricted iframe contexts. Returns true only if a copy actually succeeded.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea fallback
    }
  }

  if (typeof document === 'undefined') return false;

  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', 'true');
  ta.style.position = 'fixed';
  ta.style.top = '-9999px';
  ta.style.left = '-9999px';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  ta.setSelectionRange(0, text.length);

  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  } finally {
    document.body.removeChild(ta);
  }
  return ok;
}
