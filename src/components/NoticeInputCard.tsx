import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  FileText,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ExtractionError,
  extractNoticeFile,
  type ExtractionProgress,
} from '../lib/pdfExtractor';
import type { NoticePage, SourceKind } from '../lib/types';

export interface NoticeDraft {
  text: string;
  pages?: NoticePage[];
  sourceName: string;
  sourceKind: SourceKind;
  pageCount: number;
  warning?: string;
}

interface NoticeInputCardProps {
  side: 'A' | 'B';
  title: string;
  subtitle: string;
  draft: NoticeDraft;
  resetSignal?: number;
  onChange: (next: NoticeDraft) => void;
  onClear: () => void;
}

export function NoticeInputCard({
  side,
  title,
  subtitle,
  draft,
  resetSignal = 0,
  onChange,
  onClear,
}: NoticeInputCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<ExtractionProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<ExtractionError['code'] | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (resetSignal > 0) {
      abortRef.current?.abort();
      abortRef.current = null;
      if (inputRef.current) inputRef.current.value = '';
      setIsProcessing(false);
      setProgress(null);
      setErrorMsg(null);
      setErrorCode(null);
    }
  }, [resetSignal]);

  const textareaId = `notice-${side.toLowerCase()}-textarea`;
  const fileInputId = `notice-${side.toLowerCase()}-file`;

  const processFile = async (file: File) => {
    setErrorMsg(null);
    setErrorCode(null);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsProcessing(true);
    setProgress({ phase: 'reading', percent: 8, message: 'Preparing file…' });

    try {
      const result = await extractNoticeFile(
        file,
        (prog) => { if (abortRef.current === controller) setProgress(prog); },
        controller.signal
      );

      if (abortRef.current !== controller || controller.signal.aborted) return;
      onChange({
        text: result.text,
        pages: result.pages,
        sourceName: result.sourceName,
        sourceKind: result.sourceKind,
        pageCount: result.pageCount,
        warning: result.warning,
      });
    } catch (err) {
      if (abortRef.current !== controller) return;
      if (err instanceof ExtractionError) {
        if (err.code === 'ABORTED') {
          setErrorMsg('Upload canceled. Your previous text was kept.');
          setErrorCode('ABORTED');
        } else {
          setErrorMsg(err.message);
          setErrorCode(err.code);
        }
      } else {
        setErrorMsg('Could not read the selected file. Please try pasting the text manually.');
        setErrorCode('UNKNOWN');
      }
    } finally {
      if (abortRef.current === controller) {
        setIsProcessing(false);
        setProgress(null);
        abortRef.current = null;
        if (inputRef.current) inputRef.current.value = '';
      }
    }
  };

  const handleCancelUpload = () => {
    abortRef.current?.abort();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      // User canceled file picker — do nothing destructive
      return;
    }
    void processFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    void processFile(file);
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    // Manual edits take priority over an asynchronous file extraction.
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setIsProcessing(false);
      setProgress(null);
      if (inputRef.current) inputRef.current.value = '';
    }
    // Detect explicit [Page N] markers or form feeds to reflect accurate page count
    let pageCount = value.trim() ? 1 : 0;
    if (value.includes('\f')) {
      pageCount = value.split('\f').filter((s) => s.trim()).length || 1;
    } else {
      const markerMatches = value.match(/(?:^|\n)\s*(?:[-–—]{2,}\s*)?\[?\s*Page\s+\d+\s*\]?(?:\s*[-–—]{2,})?\s*(?=\n|$)/gi);
      if (markerMatches && markerMatches.length > 0) {
        pageCount = markerMatches.length;
      }
    }

    onChange({
      text: value,
      // Clearing pre-extracted pages if the user manually edits the text ensures excerpts stay truthful
      pages: undefined,
      sourceName: draft.sourceKind === 'pdf' || draft.sourceKind === 'txt' ? `${draft.sourceName} (edited)` : `Notice ${side} (pasted)`,
      sourceKind: 'paste',
      pageCount,
      warning: undefined,
    });
  };

  const handleRemoveFile = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsProcessing(false);
    setProgress(null);
    if (inputRef.current) inputRef.current.value = '';
    setErrorMsg(null);
    setErrorCode(null);
    onClear();
  };

  const hasContent = draft.text.trim().length > 0;
  const isFileSource = draft.sourceKind === 'pdf' || draft.sourceKind === 'txt' || draft.sourceKind === 'sample';

  return (
    <section
      aria-labelledby={`notice-${side.toLowerCase()}-heading`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDragging(false);
      }}
      onDrop={handleDrop}
      className={`flex w-full min-w-0 flex-col rounded-xl border p-4 sm:p-6 transition-colors ${
        isDragging
          ? 'border-indigo-accent bg-indigo-tint/45'
          : side === 'A'
            ? 'border-rule-strong bg-[#f6f3ec]'
            : 'border-indigo-accent/35 bg-paper shadow-[0_1px_2px_rgba(17,28,53,0.04)]'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={`font-mono text-[11px] font-semibold uppercase tracking-wide ${
                side === 'A' ? 'text-ink-soft' : 'text-indigo-accent'
              }`}
            >
              Sheet {side}
            </span>
            <span className="text-rule-strong" aria-hidden="true">·</span>
            <span className="text-[11px] text-ink-soft">
              {side === 'A' ? 'Older baseline' : 'Newer / correction'}
            </span>
          </div>
          <h2
            id={`notice-${side.toLowerCase()}-heading`}
            className="mt-1 text-xl font-semibold text-ink"
          >
            {title}
          </h2>
          <p className="mt-0.5 text-xs text-ink-soft">{subtitle}</p>
        </div>

        {/* Upload / Replace trigger */}
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            id={fileInputId}
            aria-label={`Upload file for Notice ${side}`}
            type="file"
            accept=".txt,.md,.text,.pdf,text/plain,application/pdf"
            onChange={handleFileChange}
            className="sr-only"
            disabled={isProcessing}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={isProcessing}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-rule-strong bg-ivory px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-stone-warm disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isFileSource && hasContent ? (
              <>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Replace file
              </>
            ) : (
              <>
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Upload TXT / MD / PDF
              </>
            )}
          </button>
        </div>
      </div>

      {/* File provenance bar when loaded */}
      {hasContent && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-y border-rule py-2.5 text-xs">
          <div className="flex min-w-0 items-center gap-2 text-ink">
            <FileText className="h-4 w-4 shrink-0 text-indigo-accent" aria-hidden="true" />
            <span className="truncate font-medium" title={draft.sourceName}>
              {draft.sourceName}
            </span>
            <span className="text-ink-soft shrink-0" aria-hidden="true">·</span>
            <span className="font-mono text-ink-muted tabular-nums shrink-0">
              {draft.pageCount} {draft.pageCount === 1 ? 'page' : 'pages'}
            </span>
          </div>
          <button
            type="button"
            onClick={handleRemoveFile}
            className="inline-flex min-h-[36px] items-center gap-1 rounded px-2 text-xs font-medium text-ink-muted transition-colors hover:bg-crimson-tint hover:text-crimson whitespace-nowrap shrink-0 cursor-pointer"
            aria-label={`Remove Notice ${side} content`}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Remove
          </button>
        </div>
      )}

      {/* Active extraction progress */}
      {isProcessing && progress && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 rounded-md border border-indigo-accent/30 bg-indigo-tint/60 p-3.5"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-ink">{progress.message}</span>
            <button
              type="button"
              onClick={handleCancelUpload}
              className="inline-flex min-h-[32px] items-center gap-1 rounded px-2 text-xs font-medium text-crimson hover:bg-crimson-tint cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel
            </button>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-paper">
            <div
              className="h-full bg-indigo-accent transition-transform duration-150 ease-out origin-left"
              style={{ transform: `scaleX(${Math.max(0.05, progress.percent / 100)})` }}
            />
          </div>
        </div>
      )}

      {/* Partial page warning */}
      {draft.warning && !errorMsg && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-md border border-ochre-border bg-ochre-tint p-3 text-xs leading-relaxed text-ochre"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{draft.warning}</span>
        </div>
      )}

      {/* Error / Scanned PDF warning with manual paste fallback */}
      {errorMsg && (
        <div
          role="alert"
          className="mt-4 rounded-md border border-crimson-border bg-crimson-tint p-3.5 text-xs leading-relaxed text-crimson"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-medium">
                  {errorCode === 'SCANNED_PDF'
                    ? 'Scanned or image-only PDF detected'
                    : errorCode === 'ABORTED'
                      ? 'Upload canceled'
                      : 'Could not extract file'}
                </p>
                <p className="mt-1 text-ink">{errorMsg}</p>
                {errorCode === 'SCANNED_PDF' && (
                  <button
                    type="button"
                    onClick={() => textareaRef.current?.focus()}
                    className="mt-2 font-medium text-indigo-accent underline underline-offset-2 cursor-pointer"
                  >
                    Focus text box to paste manually
                  </button>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setErrorCode(null);
              }}
              className="rounded p-1 text-ink-muted hover:bg-paper hover:text-ink cursor-pointer"
              aria-label="Dismiss error message"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Textarea */}
      <label htmlFor={textareaId} className="sr-only">
        {title} text content
      </label>
      <textarea
        ref={textareaRef}
        id={textareaId}
        value={draft.text}
        onChange={handleTextChange}
        rows={8}
        spellCheck={false}
        placeholder={
          side === 'A'
            ? 'Paste older notice text here, or drop a .txt / text-based .pdf file…\n\nTip: Mark page breaks with [Page 2] if pasting multiple pages.'
            : 'Paste newer notice or correction text here, or drop a .txt / text-based .pdf file…\n\nExample: Correction: Friday Group 2 Python Lab moves to Lab B; all other details unchanged.'
        }
        className="mt-4 w-full flex-1 resize-y rounded-md border border-rule bg-ivory/60 px-3.5 py-3 font-mono text-[13px] leading-relaxed text-ink placeholder:font-sans placeholder:text-ink-soft/80 focus:border-indigo-accent focus:bg-paper focus:outline-none"
      />

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-soft">
        <span>Limits: TXT up to 2 MB · PDF up to 10 MB</span>
        <span className="font-mono tabular-nums">
          {draft.text.trim() ? `${draft.text.trim().length.toLocaleString()} chars` : 'Empty'}
        </span>
      </div>
    </section>
  );
}
