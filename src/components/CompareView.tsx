import { useEffect, useState } from 'react';
import { AlertTriangle, GitCompareArrows, RotateCcw, Trash2 } from 'lucide-react';
import { compareNotices } from '../lib/diffEngine';
import { SAMPLE_PAIRS } from '../lib/samples';
import type { ComparisonResult } from '../lib/types';
import { ComparisonResults } from './ComparisonResults';
import { NoticeInputCard, type NoticeDraft } from './NoticeInputCard';

interface CompareViewProps {
  initialSampleId?: string | null;
  onConsumeSample: () => void;
}

const EMPTY_DRAFT = (side: 'A' | 'B'): NoticeDraft => ({
  text: '',
  pages: undefined,
  sourceName: `Notice ${side}`,
  sourceKind: 'paste',
  pageCount: 0,
  warning: undefined,
});

export function CompareView({ initialSampleId, onConsumeSample }: CompareViewProps) {
  const [noticeA, setNoticeA] = useState<NoticeDraft>(() => EMPTY_DRAFT('A'));
  const [noticeB, setNoticeB] = useState<NoticeDraft>(() => EMPTY_DRAFT('B'));
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);
  const [result, setResult] = useState<ComparisonResult | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [lastRunStatus, setLastRunStatus] = useState<string | null>(null);
  const [inputsChanged, setInputsChanged] = useState(false);

  // A comparison is a snapshot of both inputs, including provenance. Never
  // expose its lookup or export actions after either draft changes.
  const invalidateComparison = () => {
    if (result) setInputsChanged(true);
    setResult(null);
    setValidationError(null);
    setLastRunStatus(null);
  };

  const loadSample = (sampleId: string, autoCompare = true) => {
    const sample = SAMPLE_PAIRS.find((s) => s.id === sampleId);
    if (!sample) return;

    const draftA: NoticeDraft = {
      text: sample.noticeA.text,
      pages: undefined,
      sourceName: sample.noticeA.sourceName,
      sourceKind: 'sample',
      pageCount: sample.noticeA.pageCount,
    };
    const draftB: NoticeDraft = {
      text: sample.noticeB.text,
      pages: undefined,
      sourceName: sample.noticeB.sourceName,
      sourceKind: 'sample',
      pageCount: sample.noticeB.pageCount,
    };

    setResetSignal((n) => n + 1);
    setNoticeA(draftA);
    setNoticeB(draftB);
    setActiveSampleId(sample.id);
    setValidationError(null);
    setInputsChanged(false);

    if (autoCompare) {
      const start = performance.now();
      const comparison = compareNotices(
        {
          text: draftA.text,
          pages: draftA.pages,
          sourceName: draftA.sourceName,
          sourceKind: draftA.sourceKind,
          pageCount: draftA.pageCount,
        },
        {
          text: draftB.text,
          pages: draftB.pages,
          sourceName: draftB.sourceName,
          sourceKind: draftB.sourceKind,
          pageCount: draftB.pageCount,
        }
      );
      const elapsedMs = Math.max(1, Math.round(performance.now() - start));
      setResult(comparison);
      setLastRunStatus(
        `Loaded "${sample.label}" and reconciled locally in ${elapsedMs} ms.`
      );
    } else {
      setResult(null);
      setLastRunStatus(null);
    }
  };

  useEffect(() => {
    if (initialSampleId) {
      loadSample(initialSampleId, true);
      onConsumeSample();
    }
  }, [initialSampleId]);

  const handleCompare = () => {
    setValidationError(null);
    setResult(null);
    setLastRunStatus(null);

    if (!noticeA.text.trim() && !noticeB.text.trim()) {
      setValidationError('Add both Notice A (older) and Notice B (newer) before comparing.');
      return;
    }
    if (!noticeA.text.trim()) {
      setValidationError('Notice A is empty. Paste text or upload a file for the older notice.');
      return;
    }
    if (!noticeB.text.trim()) {
      setValidationError('Notice B is empty. Paste text or upload a file for the newer notice.');
      return;
    }

    const start = performance.now();
    const comparison = compareNotices(
      {
        text: noticeA.text,
        pages: noticeA.pages,
        sourceName: noticeA.sourceName,
        sourceKind: noticeA.sourceKind,
        pageCount: noticeA.pageCount,
      },
      {
        text: noticeB.text,
        pages: noticeB.pages,
        sourceName: noticeB.sourceName,
        sourceKind: noticeB.sourceKind,
        pageCount: noticeB.pageCount,
      }
    );
    const elapsedMs = Math.max(1, Math.round(performance.now() - start));

    setResult(comparison);
    setInputsChanged(false);
    setLastRunStatus(
      `Reconciled ${comparison.clausesA.length} Notice A and ${comparison.clausesB.length} Notice B clause(s) locally in ${elapsedMs} ms.`
    );
    window.setTimeout(() => {
      document.getElementById('results-heading')?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start',
      });
    }, 60);
  };

  const handleClearComparison = () => {
    setResult(null);
    setValidationError(null);
    setLastRunStatus(null);
    setInputsChanged(false);
  };

  const handleResetAll = () => {
    setResetSignal((n) => n + 1);
    setNoticeA(EMPTY_DRAFT('A'));
    setNoticeB(EMPTY_DRAFT('B'));
    setActiveSampleId(null);
    setResult(null);
    setValidationError(null);
    setLastRunStatus(null);
    setInputsChanged(false);
  };

  const activeSample = SAMPLE_PAIRS.find((s) => s.id === activeSampleId);

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      {/* Workspace header */}
      <div className="no-print flex min-w-0 flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0 max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Compare notices
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
            Load the older notice as Notice A and the newer revision or correction as Notice B. Everything is analyzed locally in your browser.
          </p>
        </div>

        {/* Sample loader */}
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-xs text-ink-soft mr-1">Samples:</span>
          {SAMPLE_PAIRS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => loadSample(sample.id, true)}
              className={`min-h-[40px] max-w-full rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                activeSampleId === sample.id
                  ? 'border-indigo-accent bg-indigo-tint text-indigo-accent'
                  : 'border-rule-strong bg-paper text-ink hover:bg-stone-warm'
              }`}
            >
              {sample.label}
            </button>
          ))}
        </div>
      </div>

      {/* Active sample context description */}
      {activeSample && (
        <div className="no-print mt-5 rounded-md border border-rule bg-stone-warm/60 px-4 py-3 text-xs leading-relaxed text-ink-muted break-words">
          <span className="font-semibold text-ink">Fictional sample loaded — {activeSample.label}:</span>{' '}
          {activeSample.description}
        </div>
      )}

      {/* Dual input panels (stack cleanly on mobile 360px+) */}
      <div className="no-print mt-6 grid min-w-0 gap-6 lg:grid-cols-2">
        <NoticeInputCard
          side="A"
          title="Notice A (older)"
          subtitle="Original timetable, exam schedule, or circular"
          draft={noticeA}
          resetSignal={resetSignal}
          onChange={(next) => {
            setNoticeA(next);
            setActiveSampleId(null);
            invalidateComparison();
          }}
          onClear={() => {
            setNoticeA(EMPTY_DRAFT('A'));
            setActiveSampleId(null);
            invalidateComparison();
          }}
        />

        <NoticeInputCard
          side="B"
          title="Notice B (newer)"
          subtitle="Revised version or abbreviated correction note"
          draft={noticeB}
          resetSignal={resetSignal}
          onChange={(next) => {
            setNoticeB(next);
            setActiveSampleId(null);
            invalidateComparison();
          }}
          onClear={() => {
            setNoticeB(EMPTY_DRAFT('B'));
            setActiveSampleId(null);
            invalidateComparison();
          }}
        />
      </div>

      {/* Validation error */}
      {validationError && (
        <div
          role="alert"
          className="no-print mt-5 flex items-start gap-2.5 rounded-md border border-crimson-border bg-crimson-tint px-4 py-3 text-sm text-crimson"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{validationError}</span>
        </div>
      )}

      {/* Primary actions */}
      <div className="no-print mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleCompare}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-ink px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-accent whitespace-nowrap shrink-0 cursor-pointer"
        >
          <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
          Compare notices
        </button>

        {result && (
          <button
            type="button"
            onClick={handleClearComparison}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-rule-strong bg-paper px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-stone-warm whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Clear comparison
          </button>
        )}

        <button
          type="button"
          onClick={handleResetAll}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-rule bg-transparent px-4 py-2.5 text-sm font-medium text-ink-muted transition-colors hover:bg-stone-warm hover:text-ink whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Reset all
        </button>

        {lastRunStatus && (
          <p
            role="status"
            aria-live="polite"
            className="text-xs text-ink-soft font-mono tabular-nums"
          >
            {lastRunStatus}
          </p>
        )}
      </div>

      {/* Empty results guidance before first run */}
      {!result && (
        <div className="no-print mt-10 rounded-lg border border-rule border-dashed bg-paper/70 px-6 py-10 text-center">
          <p className="text-base font-medium text-ink" role="status">{inputsChanged ? 'Inputs changed. Compare notices again to see current results.' : 'Ready to reconcile'}</p>
          <p className="mt-1.5 text-sm text-ink-muted">
            Paste text or upload TXT/PDF files into both panels above, then click <strong>Compare notices</strong> — or select a fictional sample above to see structured evidence immediately.
          </p>
        </div>
      )}

      {/* Rich deterministic results */}
      {result && (
        <ComparisonResults
          key={`${result.comparedAtIso}-${activeSampleId ?? 'custom'}`}
          result={result}
          suggestedLookup={activeSample?.suggestedLookup}
        />
      )}
    </div>
  );
}
