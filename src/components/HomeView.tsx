import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  FileText,
  Lock,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeViewProps {
  onStartCompare: () => void;
  onTrySample: (sampleId?: string) => void;
  onViewHowItWorks: () => void;
}

type PreviewId = 'correction' | 'revised' | 'ambiguous';

const PREVIEW_SCENES: Record<
  PreviewId,
  {
    sampleId: string;
    tabLabel: string;
    docATitle: string;
    docAPage: string;
    docBTitle: string;
    docBPage: string;
    rowsA: Array<{ text: string; highlight?: 'crimson' | 'neutral' | 'amber' }>;
    rowsB: Array<{ text: string; highlight?: 'indigo' | 'emerald' | 'amber' }>;
    verdictLabel: string;
    verdictDetail: string;
    verdictTone: 'indigo' | 'emerald' | 'amber';
  }
> = {
  correction: {
    sampleId: 'sample-correction',
    tabLabel: 'Correction',
    docATitle: 'Notice A · Lab Timetable',
    docAPage: 'p. 1',
    docBTitle: 'Notice B · Corrigendum',
    docBPage: 'p. 1',
    rowsA: [
      { text: 'Group 2 Python Lab, Friday 10:00, Lab A.', highlight: 'crimson' },
      { text: 'Group 1 lab Tuesday 11:00, Lab C.', highlight: 'neutral' },
      { text: 'Assignment deadline 15 January.', highlight: 'neutral' },
    ],
    rowsB: [
      { text: 'Correction: Friday Group 2 Python Lab moves to Lab B;', highlight: 'indigo' },
      { text: 'all other details unchanged.', highlight: 'emerald' },
    ],
    verdictLabel: 'Room change: Lab A → Lab B',
    verdictDetail: 'Friday 10:00 unchanged · 2 other rows preserved, not deleted',
    verdictTone: 'indigo',
  },
  revised: {
    sampleId: 'sample-revised',
    tabLabel: 'Full revision',
    docATitle: 'Notice A · Circular Rev 1',
    docAPage: 'p. 1–2',
    docBTitle: 'Notice B · Circular Rev 2',
    docBPage: 'p. 1–2',
    rowsA: [
      { text: 'Group 1 CS204 Algorithms Lab, Room 204.', highlight: 'crimson' },
      { text: 'Assignment deadline 15 January.', highlight: 'crimson' },
      { text: 'Optional LaTeX Workshop, Seminar Room 2.', highlight: 'neutral' },
    ],
    rowsB: [
      { text: 'Group 1 CS204 Algorithms Lab, Room 308.', highlight: 'indigo' },
      { text: 'Assignment deadline 22 January.', highlight: 'indigo' },
      { text: 'Bring ID card and charged laptop.', highlight: 'emerald' },
    ],
    verdictLabel: '2 modified · 1 added · 1 removed',
    verdictDetail: 'Room 204 → 308 · Deadline 15 Jan → 22 Jan · Zero false course diffs',
    verdictTone: 'emerald',
  },
  ambiguous: {
    sampleId: 'sample-ambiguous',
    tabLabel: 'Ambiguous',
    docATitle: 'Notice A · Friday Schedule',
    docAPage: 'p. 1',
    docBTitle: 'Notice B · Vague Note',
    docBPage: 'p. 1',
    rowsA: [
      { text: 'Group 1 Chemistry Lab, Friday 10:00, Lab A.', highlight: 'amber' },
      { text: 'Group 2 Chemistry Lab, Friday 14:00, Lab C.', highlight: 'amber' },
    ],
    rowsB: [
      { text: 'Correction: Friday lab moves to Lab B;', highlight: 'amber' },
      { text: 'all other details unchanged.', highlight: 'emerald' },
    ],
    verdictLabel: 'Needs review · 2 candidates held',
    verdictDetail: 'Refuses to guess — neither row is marked safely preserved',
    verdictTone: 'amber',
  },
};

function InteractivePreview({ onOpenSample }: { onOpenSample: (sampleId: string) => void }) {
  const [sceneId, setSceneId] = useState<PreviewId>('correction');
  const scene = PREVIEW_SCENES[sceneId];

  const verdictStyle =
    scene.verdictTone === 'amber'
      ? 'border-ochre-border bg-ochre-tint text-ochre'
      : scene.verdictTone === 'emerald'
        ? 'border-emerald-border bg-emerald-tint text-emerald-ink'
        : 'border-indigo-accent/30 bg-indigo-tint text-indigo-accent';

  return (
    <figure className="m-0 w-full min-w-0 rounded-xl border border-rule bg-paper p-4 sm:p-5">
      {/* Interactive mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-3.5">
        <div
          role="tablist"
          aria-label="Preview reconciliation scenarios"
          className="inline-flex flex-wrap items-center gap-1 rounded-md border border-rule bg-stone-warm p-1"
        >
          {(['correction', 'revised', 'ambiguous'] as const).map((id) => {
            const active = sceneId === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSceneId(id)}
                className={`min-h-[34px] rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'bg-paper text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {PREVIEW_SCENES[id].tabLabel}
              </button>
            );
          })}
        </div>
        <span className="font-mono text-[11px] text-ink-soft">Interactive preview</span>
      </div>

      {/* Offset A/B notice sheets */}
      <div key={sceneId} className="nd-reveal mt-5 grid min-w-0 gap-4 sm:grid-cols-2">
        {/* Notice A sheet — warm archival stone paper */}
        <div className="min-w-0 rounded-lg border border-rule-strong bg-ivory/90 p-3.5">
          <div className="flex items-baseline justify-between gap-2 border-b border-rule pb-2 text-[11px]">
            <span className="font-semibold text-ink truncate">{scene.docATitle}</span>
            <span className="font-mono text-ink-soft shrink-0">{scene.docAPage}</span>
          </div>
          <div className="mt-3 space-y-2 text-xs leading-relaxed">
            {scene.rowsA.map((row, idx) => (
              <div
                key={idx}
                className={`rounded border px-2.5 py-2 break-words font-mono text-[11px] ${
                  row.highlight === 'crimson'
                    ? 'border-crimson-border bg-crimson-tint text-crimson'
                    : row.highlight === 'amber'
                      ? 'border-ochre-border bg-ochre-tint text-ochre'
                      : 'border-transparent bg-paper/70 text-ink-muted'
                }`}
              >
                {row.text}
              </div>
            ))}
          </div>
        </div>

        {/* Notice B sheet — crisp white with subtle indigo top accent */}
        <div className="min-w-0 rounded-lg border border-indigo-accent/30 bg-paper p-3.5 shadow-[0_1px_2px_rgba(17,28,53,0.04)]">
          <div className="flex items-baseline justify-between gap-2 border-b border-rule pb-2 text-[11px]">
            <span className="font-semibold text-indigo-accent truncate">{scene.docBTitle}</span>
            <span className="font-mono text-ink-soft shrink-0">{scene.docBPage}</span>
          </div>
          <div className="mt-3 space-y-2 text-xs leading-relaxed">
            {scene.rowsB.map((row, idx) => (
              <div
                key={idx}
                className={`rounded border px-2.5 py-2 break-words font-mono text-[11px] ${
                  row.highlight === 'indigo'
                    ? 'border-indigo-accent/30 bg-indigo-tint text-indigo-accent'
                    : row.highlight === 'emerald'
                      ? 'border-emerald-border bg-emerald-tint text-emerald-ink'
                      : 'border-ochre-border bg-ochre-tint text-ochre'
                }`}
              >
                {row.text}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Verdict bar */}
      <div className={`mt-4 flex flex-col gap-2 rounded-lg border px-3.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between ${verdictStyle}`}>
        <div className="min-w-0">
          <p className="font-semibold flex items-center gap-1.5">
            {scene.verdictTone === 'amber' ? (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{scene.verdictLabel}</span>
          </p>
          <p className="mt-0.5 text-[11px] opacity-90">{scene.verdictDetail}</p>
        </div>

        <button
          type="button"
          onClick={() => onOpenSample(scene.sampleId)}
          className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-md border border-current/25 bg-paper/90 px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-paper whitespace-nowrap shrink-0 cursor-pointer"
        >
          Open in workspace
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </figure>
  );
}

export function HomeView({
  onStartCompare,
  onTrySample,
  onViewHowItWorks,
}: HomeViewProps) {
  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 px-4 py-10 sm:px-6 sm:py-16 lg:px-8">
      {/* Editorial Hero */}
      <section className="grid min-w-0 items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="min-w-0 lg:col-span-5">
          <p className="text-sm font-medium text-indigo-accent">
            Built for students &amp; campus coordinators
          </p>
          <h1 className="mt-3 text-3xl font-semibold leading-[1.1] tracking-tight text-ink sm:text-5xl break-words">
            Know exactly what changed between two notices.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-muted">
            Compare an older timetable, exam schedule, or circular against a newer revision directly in your browser. Spot room moves, shifted deadlines, preserved clauses, and ambiguous edits — always backed by side-by-side excerpts.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onStartCompare}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-ink px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-accent whitespace-nowrap shrink-0 cursor-pointer"
            >
              Compare notices
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onTrySample('sample-correction')}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-rule-strong bg-paper px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-stone-warm whitespace-nowrap shrink-0 cursor-pointer"
            >
              Try sample
            </button>

            <PWAInstallButton variant="inline" />
          </div>

          {/* Quiet capability facts (no pill capsules) */}
          <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-rule pt-5 text-xs">
            <div>
              <dt className="text-ink-soft">Processing</dt>
              <dd className="mt-0.5 font-semibold text-ink">100% local</dd>
            </div>
            <div>
              <dt className="text-ink-soft">Inputs</dt>
              <dd className="mt-0.5 font-semibold text-ink">Paste · TXT · PDF</dd>
            </div>
            <div>
              <dt className="text-ink-soft">Exports</dt>
              <dd className="mt-0.5 font-semibold text-ink">TXT · CSV · Print</dd>
            </div>
          </dl>
        </div>

        <div className="min-w-0 lg:col-span-7">
          <InteractivePreview onOpenSample={(id) => onTrySample(id)} />
        </div>
      </section>

      {/* Editorial 3-step value narrative */}
      <section className="mt-16 border-t border-rule pt-12 sm:mt-20">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Why students prefer NoticeDiff over plain text diffs
          </h2>
          <p className="mt-3 text-base leading-relaxed text-ink-muted">
            When a department posts a one-line corrigendum instead of reprinting a whole schedule, generic diff tools mark every other row deleted. NoticeDiff reads the structure carefully and never guesses.
          </p>
        </div>

        <div className="mt-10 grid gap-8 md:grid-cols-3">
          <div className="space-y-2">
            <p className="font-mono text-xs font-medium text-indigo-accent tabular-nums">01.</p>
            <h3 className="text-xl font-semibold text-ink">Corrections stay honest</h3>
            <p className="text-sm leading-relaxed text-ink-muted">
              Distinguishes source-stated amendments such as <em>&ldquo;moves to Lab B; all other details unchanged&rdquo;</em> from full replacement circulars so active rows stay preserved.
            </p>
          </div>

          <div className="space-y-2">
            <p className="font-mono text-xs font-medium text-indigo-accent tabular-nums">02.</p>
            <h3 className="text-xl font-semibold text-ink">Ambiguity never hides</h3>
            <p className="text-sm leading-relaxed text-ink-muted">
              If two Friday labs match a vague correction note, both candidates stay held in <strong>Needs review</strong> instead of quietly guessing which group moved.
            </p>
          </div>

          <div className="space-y-2">
            <p className="font-mono text-xs font-medium text-indigo-accent tabular-nums">03.</p>
            <h3 className="text-xl font-semibold text-ink">Page-cited evidence</h3>
            <p className="text-sm leading-relaxed text-ink-muted">
              Extracts text-based PDFs directly in the browser with page numbers, verifies whether a specific group (like <span className="font-mono text-xs">Group 3</span>) is stated, and exports clean TXT/CSV summaries.
            </p>
          </div>
        </div>
      </section>

      {/* Try fictional samples */}
      <section className="mt-16 border-t border-rule pt-12">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-ink">
              Test with fictional campus notices
            </h2>
            <p className="mt-1.5 text-sm text-ink-muted">
              Zero personal documents bundled. Click any scenario to open the full workspace with evidence.
            </p>
          </div>
          <button
            type="button"
            onClick={onViewHowItWorks}
            className="self-start text-sm font-medium text-indigo-accent hover:underline underline-offset-4 sm:self-auto cursor-pointer whitespace-nowrap"
          >
            Methodology &amp; limits
          </button>
        </div>

        <div className="mt-7 grid gap-5 md:grid-cols-3">
          <button
            type="button"
            onClick={() => onTrySample('sample-correction')}
            className="group flex flex-col items-start rounded-xl border border-rule bg-paper p-5 text-left transition-colors hover:border-indigo-accent/50 cursor-pointer"
          >
            <FileText className="h-5 w-5 text-indigo-accent" aria-hidden="true" />
            <h3 className="mt-3.5 text-lg font-semibold text-ink group-hover:text-indigo-accent transition-colors">
              Abbreviated correction
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Group 2 Python Lab moves Lab A → Lab B while Friday 10:00 stays unchanged and other rows are preserved.
            </p>
            <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-ink group-hover:text-indigo-accent">
              Open sample <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onTrySample('sample-revised')}
            className="group flex flex-col items-start rounded-xl border border-rule bg-paper p-5 text-left transition-colors hover:border-indigo-accent/50 cursor-pointer"
          >
            <FileText className="h-5 w-5 text-emerald-ink" aria-hidden="true" />
            <h3 className="mt-3.5 text-lg font-semibold text-ink group-hover:text-indigo-accent transition-colors">
              Full revised circular
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Two-page circular with room move, deadline shift, added instruction, and removed optional workshop.
            </p>
            <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-ink group-hover:text-indigo-accent">
              Open sample <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onTrySample('sample-ambiguous')}
            className="group flex flex-col items-start rounded-xl border border-rule bg-paper p-5 text-left transition-colors hover:border-indigo-accent/50 cursor-pointer"
          >
            <FileText className="h-5 w-5 text-ochre" aria-hidden="true" />
            <h3 className="mt-3.5 text-lg font-semibold text-ink group-hover:text-indigo-accent transition-colors">
              Ambiguous duplicate
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Two Friday labs match a vague correction note. Both stay in pending review without false safety claims.
            </p>
            <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-ink group-hover:text-indigo-accent">
              Open sample <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </button>
        </div>
      </section>

      {/* Installable & private section */}
      <section className="mt-16 border-t border-rule pt-12">
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-rule bg-paper p-6">
            <Lock className="h-5 w-5 text-emerald-ink" aria-hidden="true" />
            <h2 className="mt-3 text-xl font-semibold text-ink">Private by architecture</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              Zero backend, zero accounts, zero API keys, and zero external assets. Every notice stays strictly in browser memory, and the service worker never caches uploaded documents or pasted text.
            </p>
          </div>

          <div className="rounded-xl border border-rule bg-paper p-6">
            <WifiOff className="h-5 w-5 text-indigo-accent" aria-hidden="true" />
            <h2 className="mt-3 text-xl font-semibold text-ink">Install &amp; offline ready</h2>
            <p className="mt-2 mb-4 text-sm leading-relaxed text-ink-muted">
              Add NoticeDiff to your home screen or desktop app launcher for a fast standalone notice checker. After initial load, pasted text comparison runs offline from the cached app shell.
            </p>
            <PWAInstallButton variant="panel" />
          </div>
        </div>
      </section>

      {/* Subtle footer trust line */}
      <p className="mt-10 flex items-center gap-2 text-xs text-ink-soft">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-ink" aria-hidden="true" />
        <span>Deterministic engine · Identical inputs always yield identical, reproducible results.</span>
      </p>
    </div>
  );
}
