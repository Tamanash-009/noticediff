import { AlertTriangle, ArrowRight, ShieldCheck } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface HowItWorksViewProps {
  onStartCompare: () => void;
}

export function HowItWorksView({ onStartCompare }: HowItWorksViewProps) {
  return (
    <div className="mx-auto w-full max-w-4xl min-w-0 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <p className="text-sm font-medium text-indigo-accent">Methodology &amp; transparency</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
        How NoticeDiff reconciles two versions
      </h1>
      <p className="mt-4 text-base leading-relaxed text-ink-muted">
        NoticeDiff is a deterministic, browser-local reconciliation tool built for university timetables, exam schedules, lab circulars, and corrigenda. It uses explicit parsing rules — not a probabilistic chatbot — so every reported change is traceable to exact source excerpts.
      </p>

      {/* Sections */}
      <div className="mt-12 space-y-12 border-t border-rule pt-10">
        <section>
          <h2 className="text-2xl font-semibold text-ink">1. Structured fields extracted</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            When analyzing each clause, the engine looks for standard campus notice identifiers while keeping the full original sentence verbatim for side-by-side evidence:
          </p>
          <dl className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-md border border-rule bg-paper p-4">
              <dt className="text-sm font-semibold text-ink">Groups &amp; batches</dt>
              <dd className="mt-1 text-xs leading-relaxed text-ink-muted font-mono">
                Group 1, Group 2, Batch A, Section B, Team 3
              </dd>
            </div>
            <div className="rounded-md border border-rule bg-paper p-4">
              <dt className="text-sm font-semibold text-ink">Courses &amp; activities</dt>
              <dd className="mt-1 text-xs leading-relaxed text-ink-muted font-mono">
                CS204, Python Lab, Algorithms Lab, Midterm, Seminar
              </dd>
            </div>
            <div className="rounded-md border border-rule bg-paper p-4">
              <dt className="text-sm font-semibold text-ink">Days, dates &amp; deadlines</dt>
              <dd className="mt-1 text-xs leading-relaxed text-ink-muted font-mono">
                Friday, 15 January, 2027-01-15, Assignment deadline…
              </dd>
            </div>
            <div className="rounded-md border border-rule bg-paper p-4">
              <dt className="text-sm font-semibold text-ink">Times &amp; rooms / venues</dt>
              <dd className="mt-1 text-xs leading-relaxed text-ink-muted font-mono">
                10:00, 14:30, 9:00 AM, Lab A, Room 204, Lecture Hall 1
              </dd>
            </div>
          </dl>
        </section>

        <section>
          <h2 className="text-2xl font-semibold text-ink">2. Source-stated corrections vs. ordinary diffs</h2>
          <div className="mt-3 space-y-3 text-sm leading-relaxed text-ink-muted">
            <p>
              University departments often release a short follow-up line such as <em>&ldquo;Correction: Friday Group 2 Python Lab moves to Lab B; all other details unchanged.&rdquo;</em>
            </p>
            <p>
              A plain diff tool treats every unmentioned line from Notice A as deleted. NoticeDiff detects explicit amendment cues and preservation clauses, preserves unmentioned entries as active, keeps unchanged fields (like <span className="font-mono text-ink">Friday 10:00</span>) intact, and labels the venue change as a <strong>Correction (stated in source)</strong> rather than a mere chronological difference.
            </p>
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-semibold text-ink">3. Refusing to guess on ambiguity</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            Whenever two or more rows in Notice A match a line in Notice B closely (for example, duplicate Friday labs without a group number), or when Notice B mentions a correction without giving a replacement value, NoticeDiff flags the item as <strong>Needs review</strong> and surfaces the candidate excerpts side-by-side. You can also use the lookup bar to check whether a group or room is actually stated in either notice.
          </p>
        </section>

        <section>
          <h2 className="text-2xl font-semibold text-ink">4. Honest limitations</h2>
          <ul className="mt-4 space-y-3 text-sm leading-relaxed text-ink-muted">
            <li className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ochre" aria-hidden="true" />
              <span><strong>Scanned or image-only PDFs:</strong> PDF.js extracts embedded text only. NoticeDiff does not run OCR — scanned notices display a clear warning and prompt manual text paste.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ochre" aria-hidden="true" />
              <span><strong>Complex multi-column PDF tables:</strong> Dense timetable grids with merged cells may extract out of column order. Always verify flagged items against the original PDF.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ochre" aria-hidden="true" />
              <span><strong>Offline PDF extraction:</strong> After your first complete load, pasted-text comparison works reliably offline. The bundled PDF.js worker (~1.3 MB) is precached locally when your browser allows service worker storage, though very large or unusual PDFs requiring extra font data may still need manual paste fallback offline.</span>
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-2xl font-semibold text-ink">5. Privacy &amp; offline caching</h2>
          <div className="mt-4 rounded-lg border border-rule bg-paper p-5 space-y-3 text-sm leading-relaxed text-ink-muted">
            <p className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-ink" aria-hidden="true" />
              <span>All text parsing, PDF extraction, reconciliation, and CSV/TXT export execute 100% locally inside your browser tab.</span>
            </p>
            <p>
              No backend server, database, analytics, authentication, API keys, external fonts, or AI services are used. The service worker caches only the local application shell, icons, and bundled PDF.js worker — never your pasted notices or uploaded files.
            </p>
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-semibold text-ink">6. Install as a Progressive Web App</h2>
          <div className="mt-4 rounded-lg border border-rule bg-paper p-5">
            <PWAInstallButton variant="panel" />
          </div>
        </section>
      </div>

      <div className="mt-12 border-t border-rule pt-8">
        <button
          type="button"
          onClick={onStartCompare}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-ink px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-accent cursor-pointer"
        >
          Go to comparison workspace
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
