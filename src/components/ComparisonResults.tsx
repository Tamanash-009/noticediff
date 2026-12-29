import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  Minus,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { lookupEntity } from '../lib/diffEngine';
import {
  copyTextToClipboard,
  downloadTextFile,
  formatResultAsCsv,
  formatSummaryAsText,
} from '../lib/exportUtils';
import type { ChangeCategory, ComparisonResult, DiffItem } from '../lib/types';

type FilterTab = 'all' | 'changes' | 'added' | 'removed' | 'needs_review' | 'kept';
const FILTER_TABS: FilterTab[] = ['all', 'changes', 'added', 'removed', 'needs_review', 'kept'];

interface ComparisonResultsProps {
  result: ComparisonResult;
  suggestedLookup?: string;
}

const CATEGORY_LABELS: Record<ChangeCategory | 'all', string> = {
  all: 'All categories',
  room_venue: 'Room / Venue',
  date_deadline: 'Date / Deadline',
  time: 'Time',
  group: 'Group / Batch',
  instruction: 'Instruction',
  general: 'General',
};

function statusMeta(type: DiffItem['type']) {
  switch (type) {
    case 'correction':
      return {
        label: 'Correction · Stated in source',
        shortLabel: 'Correction',
        icon: Check,
        textClass: 'text-indigo-accent',
      };
    case 'modified':
      return {
        label: 'Modified · Version difference',
        shortLabel: 'Modified',
        icon: ArrowRight,
        textClass: 'text-indigo-accent',
      };
    case 'added':
      return {
        label: 'Added in Notice B',
        shortLabel: 'Added',
        icon: Plus,
        textClass: 'text-emerald-ink',
      };
    case 'removed':
      return {
        label: 'Removed from Notice A',
        shortLabel: 'Removed',
        icon: Minus,
        textClass: 'text-crimson',
      };
    case 'preserved':
      return {
        label: 'Preserved · Source clause',
        shortLabel: 'Preserved',
        icon: ShieldCheck,
        textClass: 'text-emerald-ink',
      };
    case 'unchanged':
      return {
        label: 'Unchanged',
        shortLabel: 'Unchanged',
        icon: Check,
        textClass: 'text-ink-muted',
      };
    case 'needs_review':
      return {
        label: 'Needs review',
        shortLabel: 'Needs review',
        icon: AlertTriangle,
        textClass: 'text-ochre',
      };
  }
}

function EvidenceCard({ item }: { item: DiffItem }) {
  const meta = statusMeta(item.type);
  const Icon = meta.icon;
  const hasMultipleCandidates =
    item.candidateEvidencesA && item.candidateEvidencesA.length > 1;

  return (
    <article className="print-break-avoid w-full min-w-0 rounded-lg border border-rule bg-paper p-4 sm:p-5">
      {/* Meta kicker + category (unboxed typography, zero static pill capsules) */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className={`inline-flex items-center gap-1.5 font-semibold ${meta.textClass}`}>
          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{meta.label}</span>
        </div>
        <span className="text-ink-soft">
          {CATEGORY_LABELS[item.category]}
        </span>
      </div>

      <h3 className="mt-2 text-lg font-semibold leading-snug text-ink break-words">
        {item.title}
      </h3>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-muted break-words">
        {item.summary}
      </p>

      {/* Structured field diffs: stacked cards on narrow mobile (< 640px), table on sm+ */}
      {item.fieldDiffs.length > 0 && (
        <>
          <div className="mt-4 space-y-2 sm:hidden">
            {item.fieldDiffs.map((fd) => (
              <div
                key={`${item.id}-${fd.field}-mobile`}
                className="rounded-md border border-rule bg-ivory/60 px-3 py-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink">{fd.label}</span>
                  <span
                    className={`font-medium ${
                      fd.status === 'changed'
                        ? 'text-indigo-accent'
                        : fd.status === 'removed'
                          ? 'text-crimson'
                          : 'text-emerald-ink'
                    }`}
                  >
                    {fd.status === 'changed'
                      ? 'Changed'
                      : fd.status === 'unchanged'
                        ? 'Unchanged'
                        : fd.status === 'added'
                          ? 'Added'
                          : 'Removed'}
                  </span>
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
                  <div className="min-w-0 break-words">
                    <span className="block font-sans text-[10px] text-ink-soft">Notice A</span>
                    {fd.before ? (
                      <span
                        className={
                          fd.status === 'changed' || fd.status === 'removed'
                            ? 'text-crimson line-through decoration-crimson/60'
                            : 'text-ink-muted'
                        }
                      >
                        {fd.before}
                      </span>
                    ) : (
                      <span className="text-ink-soft">—</span>
                    )}
                  </div>
                  <div className="min-w-0 break-words">
                    <span className="block font-sans text-[10px] text-ink-soft">Notice B</span>
                    {fd.after ? (
                      <span
                        className={
                          fd.status === 'changed'
                            ? 'font-semibold text-indigo-accent'
                            : fd.status === 'added'
                              ? 'font-semibold text-emerald-ink'
                              : 'text-ink'
                        }
                      >
                        {fd.after}
                      </span>
                    ) : (
                      <span className="text-ink-soft">—</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 hidden overflow-x-auto rounded-md border border-rule bg-ivory/60 sm:block">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-rule text-ink-soft">
                  <th className="px-3 py-2 font-medium">Field</th>
                  <th className="px-3 py-2 font-medium">Notice A</th>
                  <th className="px-3 py-2 font-medium">Notice B</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {item.fieldDiffs.map((fd) => (
                  <tr key={`${item.id}-${fd.field}`}>
                    <td className="px-3 py-2 font-medium text-ink whitespace-nowrap">
                      {fd.label}
                    </td>
                    <td className="px-3 py-2 font-mono text-ink-muted tabular-nums">
                      {fd.before ? (
                        <span
                          className={
                            fd.status === 'changed' || fd.status === 'removed'
                              ? 'text-crimson line-through decoration-crimson/60'
                              : ''
                          }
                        >
                          {fd.before}
                        </span>
                      ) : (
                        <span className="text-ink-soft">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono text-ink tabular-nums">
                      {fd.after ? (
                        <span
                          className={
                            fd.status === 'changed'
                              ? 'font-semibold text-indigo-accent'
                              : fd.status === 'added'
                                ? 'font-semibold text-emerald-ink'
                                : ''
                          }
                        >
                          {fd.after}
                        </span>
                      ) : (
                        <span className="text-ink-soft">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {fd.status === 'changed' && (
                        <span className="font-medium text-indigo-accent">Changed</span>
                      )}
                      {fd.status === 'unchanged' && (
                        <span className="font-medium text-emerald-ink">Unchanged</span>
                      )}
                      {fd.status === 'added' && (
                        <span className="font-medium text-emerald-ink">Added</span>
                      )}
                      {fd.status === 'removed' && (
                        <span className="font-medium text-crimson">Removed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Side-by-side excerpts — handles multiple ambiguous Notice A candidates explicitly */}
      {(item.evidenceA || item.evidenceB || hasMultipleCandidates) && (
        <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
          <div className="min-w-0 rounded-md border border-rule bg-ivory/50 p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-[11px] text-ink-soft">
              <span className="font-semibold text-ink">
                {hasMultipleCandidates
                  ? `Notice A candidates (${item.candidateEvidencesA!.length} pending review)`
                  : 'Notice A excerpt'}
              </span>
              {!hasMultipleCandidates && (
                <span className="font-mono tabular-nums">
                  {item.evidenceA?.pageNumber ? `p. ${item.evidenceA.pageNumber}` : 'Not present'}
                </span>
              )}
            </div>

            {hasMultipleCandidates ? (
              <ul className="mt-2 space-y-2">
                {item.candidateEvidencesA!.map((cand, idx) => (
                  <li
                    key={`${item.id}-cand-${idx}`}
                    className="rounded border border-ochre-border bg-ochre-tint/70 px-2.5 py-2"
                  >
                    <div className="flex items-baseline justify-between gap-2 text-[10px] font-medium text-ochre">
                      <span>Pending review · Not confirmed preserved</span>
                      <span className="font-mono tabular-nums">p. {cand.pageNumber ?? '—'}</span>
                    </div>
                    <blockquote className="mt-1 font-mono text-xs leading-relaxed text-ink break-words [overflow-wrap:anywhere]">
                      {cand.text}
                    </blockquote>
                  </li>
                ))}
              </ul>
            ) : item.evidenceA ? (
              <blockquote className="mt-2 font-mono text-xs leading-relaxed text-ink break-words [overflow-wrap:anywhere]">
                {item.evidenceA.text}
              </blockquote>
            ) : (
              <p className="mt-2 text-xs italic text-ink-soft">
                No matching row found in Notice A.
              </p>
            )}
          </div>

          <div className="min-w-0 rounded-md border border-rule bg-ivory/50 p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-[11px] text-ink-soft">
              <span className="font-semibold text-ink">Notice B excerpt</span>
              <span className="font-mono tabular-nums">
                {item.evidenceB?.pageNumber ? `p. ${item.evidenceB.pageNumber}` : 'Not restated'}
              </span>
            </div>
            {item.evidenceB ? (
              <blockquote className="mt-2 font-mono text-xs leading-relaxed text-ink break-words [overflow-wrap:anywhere]">
                {item.evidenceB.text}
              </blockquote>
            ) : (
              <p className="mt-2 text-xs italic text-ink-soft">
                Not explicitly printed in Notice B.
              </p>
            )}
          </div>
        </div>
      )}

      {item.ambiguityNote && !hasMultipleCandidates && (
        <p className="mt-3 rounded-md border border-ochre-border bg-ochre-tint px-3 py-2 text-xs leading-relaxed text-ochre break-words">
          {item.ambiguityNote}
        </p>
      )}

      <p className="mt-3 text-xs leading-relaxed text-ink-soft break-words">
        <span className="font-medium text-ink-muted">Why:</span> {item.rationale}
      </p>
    </article>
  );
}

export function ComparisonResults({
  result,
  suggestedLookup,
}: ComparisonResultsProps) {
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [categoryFilter, setCategoryFilter] = useState<ChangeCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showKept, setShowKept] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const [exportStatus, setExportStatus] = useState<{
    message: string;
    tone: 'info' | 'warn';
  } | null>(null);
  const [exportPreview, setExportPreview] = useState<{
    format: 'txt' | 'csv';
    filename: string;
    content: string;
  } | null>(null);
  const [previewCopyState, setPreviewCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const [lookupInput, setLookupInput] = useState(suggestedLookup ?? '');
  const [activeLookupQuery, setActiveLookupQuery] = useState(suggestedLookup ?? '');

  const lookupResult = useMemo(() => {
    if (!activeLookupQuery.trim()) return null;
    return lookupEntity(result, activeLookupQuery);
  }, [result, activeLookupQuery]);

  const activeItems = useMemo(
    () =>
      result.items.filter(
        (i) => i.type !== 'preserved' && i.type !== 'unchanged'
      ),
    [result.items]
  );

  const keptItems = useMemo(
    () =>
      result.items.filter(
        (i) => i.type === 'preserved' || i.type === 'unchanged'
      ),
    [result.items]
  );

  const matchesSearchAndCategory = (item: DiffItem) => {
    if (categoryFilter !== 'all' && item.category !== categoryFilter) {
      return false;
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.searchText.includes(q) ||
      item.title.toLowerCase().includes(q) ||
      item.summary.toLowerCase().includes(q) ||
      item.rationale.toLowerCase().includes(q)
    );
  };

  const filteredPrimary = useMemo(() => {
    const source = filterTab === 'kept' ? keptItems : activeItems;
    return source.filter((item) => {
      if (!matchesSearchAndCategory(item)) return false;
      switch (filterTab) {
        case 'all':
        case 'kept':
          return true;
        case 'changes':
          return item.type === 'correction' || item.type === 'modified';
        case 'added':
          return item.type === 'added';
        case 'removed':
          return item.type === 'removed';
        case 'needs_review':
          return item.type === 'needs_review';
      }
    });
  }, [activeItems, keptItems, filterTab, categoryFilter, searchQuery]);

  const filteredKept = useMemo(
    () => keptItems.filter(matchesSearchAndCategory),
    [keptItems, categoryFilter, searchQuery]
  );

  const handleCopySummary = async () => {
    const text = formatSummaryAsText(result);
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopyState('copied');
      window.setTimeout(() => setCopyState('idle'), 2200);
    } else {
      setCopyState('error');
      setExportPreview({
        format: 'txt',
        filename: 'noticediff-summary.txt',
        content: text,
      });
      setExportStatus({
        tone: 'warn',
        message: 'Clipboard access was blocked by the browser. Select and copy from the preview panel below.',
      });
      window.setTimeout(() => setCopyState('idle'), 2600);
    }
  };

  const handleExport = (format: 'txt' | 'csv') => {
    const content = format === 'csv' ? formatResultAsCsv(result) : formatSummaryAsText(result);
    const filename = format === 'csv' ? 'noticediff-report.csv' : 'noticediff-summary.txt';
    const mimeType = format === 'csv' ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8';

    const dl = downloadTextFile(content, filename, mimeType);
    setExportStatus({
      tone: !dl.ok || dl.inEmbeddedFrame ? 'warn' : 'info',
      message: dl.message,
    });
    // Always expose preview when embedded or when download fails so users are never stuck
    if (!dl.ok || dl.inEmbeddedFrame) {
      setExportPreview({ format, filename, content });
    }
  };

  const handlePreviewCopy = async () => {
    if (!exportPreview) return;
    const ok = await copyTextToClipboard(exportPreview.content);
    setPreviewCopyState(ok ? 'copied' : 'error');
    window.setTimeout(() => setPreviewCopyState('idle'), 2200);
  };

  const handlePrint = () => {
    const prev = showKept;
    setShowKept(true);
    window.setTimeout(() => {
      window.print();
      setShowKept(prev);
    }, 60);
  };

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveLookupQuery(lookupInput.trim());
  };

  const changeCount = result.summary.corrections + result.summary.modified;
  const keptCount = result.summary.preserved + result.summary.unchanged;

  return (
    <section
      aria-labelledby="results-heading"
      className="mt-10 w-full min-w-0 border-t border-rule pt-8"
    >
      {/* Print-only header */}
      <div className="hidden print-only mb-6 border-b border-rule pb-4">
        <h1 className="text-2xl font-semibold text-ink">NoticeDiff Reconciliation Report</h1>
        <p className="mt-1 text-xs text-ink-muted">
          Notice A: {result.noticeAName} ({result.noticeAPageCount} p.) · Notice B: {result.noticeBName} ({result.noticeBPageCount} p.)
        </p>
      </div>

      {/* Mode banner & provenance */}
      <div className="flex min-w-0 flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 max-w-3xl">
          <p className="text-xs font-medium text-indigo-accent">
            {result.modeLabel}
          </p>
          <h2 id="results-heading" className="mt-1 text-2xl font-semibold text-ink sm:text-3xl">
            Reconciliation summary
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted break-words">
            {result.modeDescription}
          </p>
          <p className="mt-2 text-xs text-ink-soft font-mono tabular-nums break-words [overflow-wrap:anywhere]">
            A: {result.noticeAName} ({result.noticeAPageCount} p.) · B: {result.noticeBName} ({result.noticeBPageCount} p.)
          </p>
        </div>

        {/* Export actions (wrap cleanly at 360px+) */}
        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-rule-strong bg-paper px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-stone-warm whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copyState === 'copied' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-ink" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                {copyState === 'error' ? 'Use preview' : 'Copy summary'}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleExport('txt')}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-rule-strong bg-paper px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-stone-warm whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            TXT
          </button>

          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-rule-strong bg-paper px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-stone-warm whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            CSV
          </button>

          <button
            type="button"
            onClick={() =>
              setExportPreview({
                format: 'csv',
                filename: 'noticediff-report.csv',
                content: formatResultAsCsv(result),
              })
            }
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-rule bg-stone-warm/70 px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-stone-warm whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            Preview
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-rule-strong bg-paper px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-stone-warm whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print
          </button>
        </div>
      </div>

      {/* Honest export status message */}
      {exportStatus && (
        <div
          role="status"
          className={`no-print mt-4 flex items-start justify-between gap-3 rounded-md border px-3.5 py-2.5 text-xs leading-relaxed ${
            exportStatus.tone === 'warn'
              ? 'border-ochre-border bg-ochre-tint text-ochre'
              : 'border-emerald-border bg-emerald-tint text-emerald-ink'
          }`}
        >
          <span>{exportStatus.message}</span>
          <button
            type="button"
            onClick={() => setExportStatus(null)}
            className="shrink-0 rounded p-0.5 text-ink-muted hover:text-ink cursor-pointer"
            aria-label="Dismiss export status"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Sandbox-safe Export Preview Drawer */}
      {exportPreview && (
        <div
          role="region"
          aria-label="Export preview"
          className="no-print mt-4 rounded-lg border border-rule-strong bg-paper p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-ink">
                Export preview: <span className="font-mono">{exportPreview.filename}</span>
              </span>
              <div className="flex items-center gap-1 rounded border border-rule bg-stone-warm p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    setExportPreview({
                      format: 'txt',
                      filename: 'noticediff-summary.txt',
                      content: formatSummaryAsText(result),
                    })
                  }
                  className={`rounded px-2 py-1 font-medium cursor-pointer ${
                    exportPreview.format === 'txt' ? 'bg-paper text-ink' : 'text-ink-muted'
                  }`}
                >
                  TXT
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setExportPreview({
                      format: 'csv',
                      filename: 'noticediff-report.csv',
                      content: formatResultAsCsv(result),
                    })
                  }
                  className={`rounded px-2 py-1 font-medium cursor-pointer ${
                    exportPreview.format === 'csv' ? 'bg-paper text-ink' : 'text-ink-muted'
                  }`}
                >
                  CSV
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePreviewCopy}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-accent cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                {previewCopyState === 'copied'
                  ? 'Copied!'
                  : previewCopyState === 'error'
                    ? 'Copy blocked — select text'
                    : `Copy ${exportPreview.format.toUpperCase()}`}
              </button>
              <button
                type="button"
                onClick={() => setExportPreview(null)}
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md border border-rule text-ink-muted hover:bg-stone-warm hover:text-ink cursor-pointer"
                aria-label="Close export preview"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <label htmlFor="export-preview-textarea" className="sr-only">
            Export file contents
          </label>
          <textarea
            id="export-preview-textarea"
            readOnly
            value={exportPreview.content}
            rows={7}
            onFocus={(e) => e.currentTarget.select()}
            className="mt-3 w-full rounded-md border border-rule bg-ivory px-3 py-2 font-mono text-[11px] leading-relaxed text-ink focus:border-indigo-accent focus:outline-none"
          />
        </div>
      )}

      {/* Summary metrics grid (gap-px bg-rule prevents awkward stray borders on wrapped mobile rows) */}
      <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-rule bg-rule sm:grid-cols-3 lg:grid-cols-5">
        <div className="bg-paper p-3.5 sm:p-4">
          <dt className="text-xs text-ink-soft">Corrections &amp; edits</dt>
          <dd className="mt-1 font-mono text-2xl font-semibold text-indigo-accent tabular-nums">
            {changeCount}
          </dd>
          <dd className="mt-0.5 text-[11px] text-ink-soft tabular-nums">
            {result.summary.corrections} source-stated
          </dd>
        </div>

        <div className="bg-paper p-3.5 sm:p-4">
          <dt className="text-xs text-ink-soft">Preserved / unchanged</dt>
          <dd className="mt-1 font-mono text-2xl font-semibold text-emerald-ink tabular-nums">
            {keptCount}
          </dd>
          <dd className="mt-0.5 text-[11px] text-ink-soft tabular-nums">
            {result.summary.preserved} via clause
          </dd>
        </div>

        <div className="bg-paper p-3.5 sm:p-4">
          <dt className="text-xs text-ink-soft">Added</dt>
          <dd className="mt-1 font-mono text-2xl font-semibold text-emerald-ink tabular-nums">
            {result.summary.added}
          </dd>
          <dd className="mt-0.5 text-[11px] text-ink-soft">New in Notice B</dd>
        </div>

        <div className="bg-paper p-3.5 sm:p-4">
          <dt className="text-xs text-ink-soft">Removed</dt>
          <dd className="mt-1 font-mono text-2xl font-semibold text-crimson tabular-nums">
            {result.summary.removed}
          </dd>
          <dd className="mt-0.5 text-[11px] text-ink-soft">Omitted from B</dd>
        </div>

        <div className="col-span-2 bg-paper p-3.5 sm:col-span-2 lg:col-span-1 sm:p-4">
          <dt className="text-xs text-ink-soft">Needs review</dt>
          <dd className="mt-1 font-mono text-2xl font-semibold text-ochre tabular-nums">
            {result.summary.needsReview}
          </dd>
          <dd className="mt-0.5 text-[11px] text-ink-soft">Ambiguous or partial</dd>
        </div>
      </dl>

      {/* Engine warnings */}
      {result.warnings.length > 0 && (
        <div
          role="status"
          className="mt-5 rounded-md border border-ochre-border bg-ochre-tint p-4 text-sm text-ochre"
        >
          {result.warnings.map((w, idx) => (
            <p key={idx} className="flex items-start gap-2.5 leading-relaxed break-words">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{w}</span>
            </p>
          ))}
        </div>
      )}

      {/* Quick term/group verification checker */}
      <div className="no-print mt-6 rounded-lg border border-rule bg-stone-warm/60 p-4 sm:p-5">
        <form
          onSubmit={handleLookupSubmit}
          className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="min-w-0 flex-1">
            <label
              htmlFor="entity-lookup-input"
              className="block text-xs font-semibold text-ink"
            >
              Verify a specific group, room, or course
            </label>
            <p className="mt-0.5 text-xs text-ink-soft">
              Check whether an item is actually mentioned in Notice A or B without guessing.
            </p>
            <input
              id="entity-lookup-input"
              type="text"
              value={lookupInput}
              onChange={(e) => {
                setLookupInput(e.target.value);
                if (!e.target.value.trim()) setActiveLookupQuery('');
              }}
              placeholder="e.g., Group 3, Lab C, CS204…"
              className="mt-2 min-h-[44px] w-full rounded-md border border-rule-strong bg-paper px-3.5 text-sm text-ink placeholder:text-ink-soft focus:border-indigo-accent focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-ink px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-accent whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            Check notices
          </button>
        </form>

        {lookupResult && (
          <div
            role="status"
            className={`mt-3 rounded-md border p-3 text-xs leading-relaxed break-words ${
              lookupResult.status === 'not_stated'
                ? 'border-ochre-border bg-ochre-tint text-ochre'
                : 'border-rule bg-paper text-ink'
            }`}
          >
            <p className="font-semibold">{lookupResult.message}</p>
            {lookupResult.status === 'not_stated' && (
              <p className="mt-1 text-ink-muted">
                NoticeDiff does not infer or fabricate details that are absent from the source notices.
                {result.detectedGroups.length > 0 && (
                  <> Groups actually stated: <span className="font-mono text-ink">{result.detectedGroups.join(', ')}</span>.</>
                )}
              </p>
            )}
            {(lookupResult.foundInA.length > 0 || lookupResult.foundInB.length > 0) && (
              <div className="mt-2 space-y-1 font-mono text-[11px] text-ink-muted break-words [overflow-wrap:anywhere]">
                {lookupResult.foundInA.map((ex, i) => (
                  <p key={`la-${i}`}>
                    <strong className="text-ink">A (p. {ex.pageNumber ?? '—'}):</strong> {ex.text}
                  </p>
                ))}
                {lookupResult.foundInB.map((ex, i) => (
                  <p key={`lb-${i}`}>
                    <strong className="text-ink">B (p. {ex.pageNumber ?? '—'}):</strong> {ex.text}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Filters toolbar */}
      <div className="no-print mt-8 flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Filter comparison items"
          className="flex w-full min-w-0 flex-wrap items-center gap-1 rounded-md border border-rule bg-stone-warm p-1 lg:w-auto"
        >
          {(
            [
              { id: 'all', label: `Changes & review (${activeItems.length})` },
              { id: 'changes', label: `Edited (${changeCount})` },
              { id: 'added', label: `Added (${result.summary.added})` },
              { id: 'removed', label: `Removed (${result.summary.removed})` },
              { id: 'needs_review', label: `Needs review (${result.summary.needsReview})` },
              { id: 'kept', label: `Preserved (${keptCount})` },
            ] as Array<{ id: FilterTab; label: string }>
          ).map((tab) => {
            const active = filterTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                id={`result-tab-${tab.id}`}
                aria-selected={active}
                aria-controls="result-panel"
                tabIndex={active ? 0 : -1}
                onClick={() => setFilterTab(tab.id)}
                onKeyDown={(e) => {
                  const current = FILTER_TABS.indexOf(tab.id);
                  let next = current;
                  if (e.key === 'ArrowRight') next = (current + 1) % FILTER_TABS.length;
                  else if (e.key === 'ArrowLeft') next = (current + FILTER_TABS.length - 1) % FILTER_TABS.length;
                  else if (e.key === 'Home') next = 0;
                  else if (e.key === 'End') next = FILTER_TABS.length - 1;
                  else return;
                  e.preventDefault();
                  setFilterTab(FILTER_TABS[next]);
                  document.getElementById(`result-tab-${FILTER_TABS[next]}`)?.focus();
                }}
                className={`min-h-[38px] max-w-full rounded px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer tabular-nums ${
                  active
                    ? 'bg-paper text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:items-center lg:w-auto">
          <label htmlFor="category-filter" className="sr-only">
            Filter by category
          </label>
          <select
            id="category-filter"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as ChangeCategory | 'all')}
            className="min-h-[44px] w-full rounded-md border border-rule-strong bg-paper px-3 py-2 text-xs font-medium text-ink focus:border-indigo-accent focus:outline-none cursor-pointer sm:w-auto"
          >
            {Object.entries(CATEGORY_LABELS).map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-48">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-soft"
              aria-hidden="true"
            />
            <label htmlFor="results-search" className="sr-only">
              Search results
            </label>
            <input
              id="results-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter excerpts…"
              className="min-h-[44px] w-full rounded-md border border-rule-strong bg-paper pl-9 pr-3 py-2 text-xs text-ink placeholder:text-ink-soft focus:border-indigo-accent focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Primary evidence cards */}
      <div className="mt-6 space-y-4" id="result-panel" role="tabpanel" aria-labelledby={`result-tab-${filterTab}`} tabIndex={0}>
        {result.mode === 'identical_notices' && filterTab !== 'kept' ? (
          <div className="rounded-lg border border-emerald-border bg-emerald-tint p-6 text-center">
            <Check className="mx-auto h-6 w-6 text-emerald-ink" aria-hidden="true" />
            <h3 className="mt-2 text-lg font-semibold text-ink">
              Notices are identical
            </h3>
            <p className="mt-1 text-sm text-ink-muted">
              No changes, additions, removals, or corrections were detected between Notice A and Notice B. Expand unchanged rows below to inspect all {keptCount} lines.
            </p>
          </div>
        ) : filteredPrimary.length === 0 ? (
          <div className="rounded-lg border border-rule bg-paper p-6 text-center text-sm text-ink-muted">
            No items match the current filter.{' '}
            <button
              type="button"
              onClick={() => {
                setFilterTab('all');
                setCategoryFilter('all');
                setSearchQuery('');
              }}
              className="font-medium text-indigo-accent underline underline-offset-2 cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : (
          filteredPrimary.map((item) => <EvidenceCard key={item.id} item={item} />)
        )}
      </div>

      {/* Collapsible unchanged / preserved section */}
      {filterTab !== 'kept' && filteredKept.length > 0 && (
        <div className="mt-8 border-t border-rule pt-6">
          <button
            type="button"
            onClick={() => setShowKept((prev) => !prev)}
            aria-expanded={showKept}
            className="no-print flex min-h-[44px] w-full items-center justify-between gap-4 rounded-md border border-rule bg-stone-warm/70 px-4 py-3 text-left text-sm font-medium text-ink transition-colors hover:bg-stone-warm cursor-pointer"
          >
            <span>
              Preserved &amp; unchanged content{' '}
              <span className="font-mono text-xs text-ink-soft tabular-nums">
                ({filteredKept.length} {filteredKept.length === 1 ? 'item' : 'items'})
              </span>
            </span>
            {showKept ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
            )}
          </button>

          <div className={`${showKept ? 'mt-4 space-y-4' : 'hidden print-expand mt-4 space-y-4'}`}>
            {filteredKept.map((item) => (
              <EvidenceCard key={item.id} item={item} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
