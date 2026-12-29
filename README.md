<p align="center">
  <img src="public/pwa-192x192.png" width="96" height="96" alt="NoticeDiff logo" />
</p>

# NoticeDiff

> Know what changed. Keep the original evidence.

**Local-first · PDF + TXT · Responsive PWA · No API keys**

[**Launch NoticeDiff →**](https://noticediff.vercel.app/) · [How it works](https://noticediff.vercel.app/#how-it-works) · [Try a comparison](https://noticediff.vercel.app/#compare)

**NoticeDiff** is a local-first web application by **Tamanash Chakraborty** for reconciling two versions of a university notice, timetable, exam schedule, or circular.

Instead of running a generic text diff or sending documents to a cloud chatbot, NoticeDiff runs a deterministic parsing and reconciliation engine entirely in your browser. It distinguishes source-stated corrections (such as *"moves to Lab B; all other details unchanged"*) from ordinary additions/removals, preserves unmentioned rows, cites exact Notice A and Notice B excerpts with page numbers, and flags ambiguous matches as **Needs review** rather than guessing.

---

## Product preview

![NoticeDiff desktop landing page, captured from the actual built app](docs/preview-desktop.jpg)

![NoticeDiff comparison workspace showing a room correction, preserved rows and source excerpts](docs/preview-comparison.jpg)

<img src="docs/preview-mobile.jpg" width="390" alt="NoticeDiff mobile landing page" />

The previews use fictional campus notices, not personal documents.

## Who it helps

| Audience | Practical benefit |
| --- | --- |
| Students | Spot changes to a lab room, examination date or submission deadline without rereading every line. |
| Class representatives and campus organizers | Share a source-cited summary of revised instructions and retain the original evidence. |
| Academic coordinators | Compare versions of notices and identify ambiguous entries that require a human check. |

## Try a comparison

1. Open [NoticeDiff](https://noticediff.vercel.app/#compare) and choose the sample or paste/upload two versions of a notice.
2. Inspect changed and preserved fields, then check any **Needs review** items against the original excerpts.
3. Export the summary as TXT or CSV, or print the report. Treat the original notice as authoritative.

## At a glance

Notice A: `Group 2 Python Lab, Friday 10:00, Lab A.`  
Notice B: `Correction: Friday Group 2 Python Lab moves to Lab B; all other details unchanged.`

| Field | Before | After | Outcome |
| --- | --- | --- | --- |
| Room | Lab A | Lab B | Changed |
| Time | Friday 10:00 | Friday 10:00 | Preserved |
| Other rows | Original notice | Not restated | Preserved by explicit clause |

A lookup for an unstated Group 3 returns **Not stated**, not an invented location.

## Architecture

![NoticeDiff architecture: local source extraction, deterministic reconciliation, evidenced results and export, plus separate offline app-shell cache](docs/architecture.svg)

```mermaid
flowchart LR
    A["Notice A / Notice B<br/>PDF, TXT or pasted text"] --> B["Local extraction<br/>PDF.js worker + page references"]
    B --> C["Deterministic reconciliation<br/>field matching + correction rules"]
    C --> D["Evidence-backed results<br/>changed, preserved, needs review"]
    D --> E["TXT / CSV / print"]
    F["PWA service worker"] --> G["Static app shell only"]
```

Notice contents never leave the browser. The app uses React, TypeScript, Vite, Tailwind CSS, PDF.js, and Vite PWA / Workbox. There is no database or server runtime.

## Features

- **Browser-local input & extraction**: Paste text or upload local `.txt` (up to 2 MB) or text-based `.pdf` (up to 10 MB) files. PDF parsing uses `pdfjs-dist` with a locally bundled worker and tracks page numbers. Scanned or image-only PDFs display a clear warning and manual paste fallback.
- **Deterministic structured reconciliation**: Extracts candidate groups, courses/labs, days, dates, times, rooms/venues, and deadlines.
- **Correction vs. chronological difference**: Explicitly distinguishes source-stated amendments and preservation clauses from ordinary version differences.
- **Ambiguity safety**: Duplicate entities or corrections without an explicit replacement value are flagged **Needs review** with candidate excerpts.
- **Verification lookup**: Check whether a specific group, room, or course (for example, `Group 3`) is actually mentioned in either notice without fabricating details.
- **Filtering & evidence**: Summary counts with tabular numerals, category/status filters, search box, side-by-side excerpts with page references, and collapsed unchanged/preserved rows.
- **Exports**: Copy plain-text summary, download `.txt`, download RFC-4180 `.csv` (with formula-injection neutralization), or print a clean formatted report.
- **Original visual identity & cold-launch splash**: Crisp offset-sheet vector brand mark with folded corner, changed-line arrow motif, and verified check badge used across navigation, footer, inline HTML/CSS cold-launch splash (`#nd-splash`, fail-safe fade, reduced-motion aware), favicon, Apple touch icon, and PWA manifest icons.
- **Zero external assets**: Uses refined local editorial serif, UI sans, and monospace stacks plus a locally bundled PDF.js worker — no external font CDNs, APIs, or telemetry.
- **PWA install journey & offline status**: Visible **Install app** trigger in desktop navigation, mobile drawer, hero, and methodology page. Opens a platform-specific **Install NoticeDiff** dialog (Android Chrome/Edge, iPhone/iPad Safari, Desktop Chrome/Edge) with an explicit native install action when available, alongside honest service worker status reporting.

---

## Getting Started

```bash
npm ci
npm run dev
```

Use npm and the committed package-lock.json for reproducible installs. Node.js 22+ is recommended for scripts. The older Bun lockfile is retained for historical reference; npm is the verified release path. The development server runs at `http://localhost:3000`.

### Available scripts

- `npm run dev` — Start the Vite development server on port 3000.
- `npm run build` — Build the production bundle and generate the PWA service worker into `dist/`.
- `npm run preview` — Preview the production build locally.
- `npm run lint` — Type-check with `tsc --noEmit`.
- `npm test` — Run the unit test suite (`tests/diffEngine.test.ts`).

---

## Running Unit Tests

```bash
npm test
```

**Release checks**

| Check | Result |
| --- | --- |
| Automated regression tests | 11/11 passing |
| TypeScript check and Vite production build | Passed |
| Public Vercel correction demo and actual CSV export | Passed (4 rows, 11 columns) |
| Two real, synthetic 2-page PDF files | Correctly detected a time revision on page 2 |
| Responsive viewport widths | 360, 375, 390, 768 px, no horizontal page overflow |
| Mobile menu | Passed |
| Cold offline browser reload and sample | Passed |
| First-use PDF extraction after fresh cached-shell offline reload | Passed |
| Physical device PWA installation | Not independently tested |

Browser-level PDF/offline checks ran against the local production build; live demo and CSV were independently tested on the Vercel domain.

The test suite uses Node's built-in test runner with `tsx` (11 test cases) and covers:
- Abbreviated correction (`Lab A → Lab B` room-only change, `Python Lab` and `Friday 10:00` unchanged, unmentioned rows preserved, `Group 3` not stated)
- Span-masking regression checks preventing destination rooms (`to Lab B`), venue codes (`Room 204`, `Hall 101`, `Block B2`), and instruction prose (`for practical verification`) from contaminating Course / Activity
- Room-only, time-only (`10:00 → 14:00`), deadline-only (`15 January → 22 January`), and genuine course changes (`Python Lab → Java Lab`)
- Identical notices (zero fabricated changes)
- Full revised notice (changed room, changed deadline, added instruction without fake course, removed workshop, multi-page provenance)
- Ambiguous duplicate entity match (`Needs review`, both candidates held pending review and NOT marked preserved, while unrelated rows remain preserved)
- Correction cue without explicit revised value (`Needs review`)
- Empty inputs and unstructured text fallback
- Large document clause cap (>400 clauses triggers explicit warning)
- Real binary PDF extraction via `pdfjs-dist` across a 3-page and 2-page PDF plus blank/image-only PDF detection
- RFC-4180 CSV escaping and spreadsheet formula-injection neutralization (including whitespace-prefixed formulas)

---

## Assumptions, Limitations & Privacy

- **Zero backend / zero telemetry**: NoticeDiff requires no server, API keys, external AI calls, authentication, or database. Every notice stays in browser memory.
- **Embedded preview download note**: Some sandboxed iframe previews block programmatic `<a download>` saves. NoticeDiff detects embedded frames, avoids claiming a silent save succeeded, and opens an **Export preview** panel with selectable TXT/CSV content and a Clipboard/legacy-fallback copy button.
- **Safe offline caching**: The service worker caches only the static app shell and bundled assets (icons, scripts, styles, local `pdf.worker.min.mjs`). Uploaded files and pasted notice text are **never** cached or persisted.
- **PDF offline worker note**: The bundled `pdf.worker.min.mjs` (~1.3 MB) is included in the Workbox precache budget (`maximumFileSizeToCacheInBytes: 3 MB`). After a full initial load, the app shell is designed to support pasted-text comparison offline; unusual PDFs requiring extra font data or browsers that restrict service worker storage may require manual paste fallback offline.
- **Scale safeguards**: Uploads are capped at 2 MB (`.txt`) and 10 MB (`.pdf`), PDF extraction stops with a warning past 250,000 characters, and reconciliation caps at 400 clauses per notice with an explicit warning.
- **Scanned PDFs**: NoticeDiff does not perform OCR. Image-only PDFs display a warning prompting manual paste.
- **Complex multi-column tables**: Dense PDF tables with merged cells may extract lines out of column order. Always verify flagged or critical items against the original circular.
- **Unverified environments**: Physical-device installation and offline relaunch have not yet been independently verified. Browser-level offline reload and first-use PDF extraction passed against the production build. Responsive layouts (`min-w-0`, wrapping tabs, mobile stacked field-diff cards, `gap-px` summary grid, `overflow-x: clip`) were audited structurally across 360px/375px/390px/768px breakpoints and should also be visually checked in your target browser.

---

## Deployment

NoticeDiff builds as a pure static site with zero server runtime dependencies:

```bash
npm run build
```

Deploy the resulting `dist/` directory to a static host at its root URL, such as Vercel (Build Command: `npm run build`, Output Directory: `dist`, no environment variables required). HTTPS is required for service workers and PWA install prompts.

---

Made by Tamanash Chakraborty.

### Correctness and accessibility maintenance (29 December 2026)

The app now invalidates a comparison immediately when either source is edited or replaced, including lookup and export actions; it matches complete entity terms rather than partial IDs, and evidence page references are aligned to actual source clauses. A segment that spans multiple newer-notice pages is not assigned a fabricated citation. The install guide opens reliably, result tabs support arrow/Home/End keys, file controls have accessible names, and the manifest no longer forces portrait orientation.

Verified locally: clean npm install, strict TypeScript, production PWA build, 15 automated engine tests (including real binary PDF extraction), and 20 Chromium regression assertions including real TXT download, PDF/TXT input, desktop install guide, offline reload, 390px mobile layout, and CSP-enabled operation. Physical mobile installation and cross-browser behavior remain unverified.

Optional browser regression: run the built app locally, install Python `playwright` and `reportlab` plus Chromium, then run `ND_URL=http://127.0.0.1:4173 python tests/browser.regression.py` (set `CHROMIUM_PATH` for an existing browser executable).
