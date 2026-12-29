import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compareNotices, extractFields, lookupEntity } from '../src/lib/diffEngine.ts';
import {
  escapeCsvCell,
  formatResultAsCsv,
  formatSummaryAsText,
} from '../src/lib/exportUtils.ts';
import { SAMPLE_PAIRS } from '../src/lib/samples.ts';

/**
 * Build a minimal valid PDF buffer containing the given page texts (one string per page).
 * Used only in tests to verify real PDF.js extraction and multi-page provenance.
 */
function buildMinimalPdfBuffer(pageTexts: string[]): Uint8Array {
  const objects: string[] = [];
  const addObj = (body: string): number => {
    objects.push(body);
    return objects.length;
  };

  const fontId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const pageIds: number[] = [];
  const pagesPlaceholderIdx = addObj(''); // reserved for Pages tree

  for (const text of pageTexts) {
    const escaped = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    const stream = escaped
      ? `BT /F1 12 Tf 40 720 Td (${escaped}) Tj ET`
      : '';
    const contentId = addObj(
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
    );
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesPlaceholderIdx} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[pagesPlaceholderIdx - 1] =
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesPlaceholderIdx} 0 R >>`);

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new Uint8Array(Buffer.from(pdf, 'utf8'));
}

describe('NoticeDiff deterministic reconciliation engine', () => {
  it('handles abbreviated correction demo with room-only change and ZERO false course contamination', () => {
    const sample = SAMPLE_PAIRS.find((s) => s.id === 'sample-correction')!;
    const result = compareNotices(
      {
        text: sample.noticeA.text,
        sourceName: sample.noticeA.sourceName,
        pageCount: sample.noticeA.pageCount,
      },
      {
        text: sample.noticeB.text,
        sourceName: sample.noticeB.sourceName,
        pageCount: sample.noticeB.pageCount,
      }
    );

    assert.equal(result.mode, 'abbreviated_correction');
    assert.equal(result.summary.corrections, 1);
    assert.equal(result.summary.removed, 0, 'Must NOT treat abbreviated correction as deleting omitted rows');
    assert.equal(result.summary.preserved, 2, 'Group 1 lab and Assignment deadline must be preserved');

    const correction = result.items.find((i) => i.type === 'correction');
    assert.ok(correction, 'Expected a correction item');
    assert.equal(correction.origin, 'source_stated');

    const changedFields = correction.fieldDiffs.filter((f) => f.status !== 'unchanged');
    assert.equal(changedFields.length, 1, 'Only Room / Venue should have changed');
    assert.equal(changedFields[0].field, 'room');
    assert.equal(changedFields[0].before, 'Lab A');
    assert.equal(changedFields[0].after, 'Lab B');

    const courseDiff = correction.fieldDiffs.find((f) => f.field === 'course');
    assert.equal(courseDiff?.status, 'unchanged');
    assert.equal(courseDiff?.before, 'Python Lab');
    assert.doesNotMatch(correction.summary, /to Lab\b/i);

    const timeDiff = correction.fieldDiffs.find((f) => f.field === 'time');
    assert.equal(timeDiff?.status, 'unchanged');
    assert.equal(timeDiff?.before, '10:00');

    const dayDiff = correction.fieldDiffs.find((f) => f.field === 'day');
    assert.equal(dayDiff?.status, 'unchanged');
    assert.equal(dayDiff?.before, 'Friday');

    assert.equal(correction.evidenceA?.pageNumber, 1);
    assert.equal(correction.evidenceB?.pageNumber, 1);

    // Group 3 is NOT stated in either notice
    const group3 = lookupEntity(result, 'Group 3');
    assert.equal(group3.status, 'not_stated');
    assert.match(group3.message, /not stated/i);
  });

  it('prevents room codes, verbs, and instruction prose from contaminating Course / Activity', () => {
    const f1 = extractFields('Group 1 CS204 Algorithms Lab, Monday 09:00, Room 204.');
    assert.deepEqual(f1.room, ['Room 204']);
    assert.ok(f1.course.includes('CS204'));
    assert.ok(f1.course.includes('Algorithms Lab'));
    assert.ok(!f1.course.some((c) => /Room\s+204/i.test(c)), 'Room 204 must never be extracted as a course');

    const f2 = extractFields('Correction: Friday Group 2 Python Lab moves to Lab B; all other details unchanged.');
    assert.deepEqual(f2.room, ['Lab B']);
    assert.deepEqual(f2.course, ['Python Lab']);

    const f3 = extractFields('Bring university ID card and charged laptop for practical verification.');
    assert.deepEqual(f3.course, [], 'Instruction prose "for practical" must not become a course');

    const f4 = extractFields('Submit the report in Hall 101 before 17:00 for grading.');
    assert.deepEqual(f4.course, [], 'Prepositional prose and Hall 101 must not become courses');
    assert.deepEqual(f4.room, ['Hall 101']);
    assert.deepEqual(f4.time, ['17:00']);

    const f5 = extractFields('Please move exam seating to Block B2 for attendance check.');
    assert.deepEqual(f5.course, []);
    assert.deepEqual(f5.room, ['Block B2']);
  });

  it('handles room-only, time-only, deadline-only, and genuine course changes accurately', () => {
    // Time-only change
    const timeOnly = compareNotices(
      { text: 'Group 2 Python Lab, Friday 10:00, Lab A.' },
      { text: 'Correction: Group 2 Python Lab moved to 14:00; all other details unchanged.' }
    );
    const tItem = timeOnly.items.find((i) => i.type === 'correction');
    assert.ok(tItem);
    assert.deepEqual(
      tItem.fieldDiffs.filter((f) => f.status !== 'unchanged').map((f) => [f.field, f.before, f.after]),
      [['time', '10:00', '14:00']]
    );

    // Deadline-only change
    const deadlineOnly = compareNotices(
      { text: 'Assignment deadline 15 January.' },
      { text: 'Assignment deadline 22 January.' }
    );
    const dItem = deadlineOnly.items.find((i) => i.type === 'modified');
    assert.ok(dItem);
    const dChanged = dItem.fieldDiffs.filter((f) => f.status !== 'unchanged');
    assert.ok(dChanged.some((f) => f.field === 'deadline' && f.before === '15 January' && f.after === '22 January'));
    assert.ok(!dChanged.some((f) => f.field === 'course'));

    // Genuine course change
    const courseChange = compareNotices(
      { text: 'Group 2 Python Lab, Friday 10:00, Lab A.' },
      { text: 'Group 2 Java Lab, Friday 10:00, Lab A.' }
    );
    const cItem = courseChange.items.find((i) => i.type === 'modified');
    assert.ok(cItem);
    assert.deepEqual(
      cItem.fieldDiffs.filter((f) => f.status !== 'unchanged').map((f) => [f.field, f.before, f.after]),
      [['course', 'Python Lab', 'Java Lab']]
    );
  });

  it('detects identical notices cleanly with zero fabricated changes', () => {
    const text = 'Group 2 Python Lab, Friday 10:00, Lab A.\nAssignment deadline 15 January.';
    const result = compareNotices({ text }, { text });

    assert.equal(result.mode, 'identical_notices');
    assert.equal(result.summary.corrections, 0);
    assert.equal(result.summary.modified, 0);
    assert.equal(result.summary.added, 0);
    assert.equal(result.summary.removed, 0);
    assert.equal(result.summary.needsReview, 0);
    assert.equal(result.summary.unchanged, 2);
  });

  it('detects full revised notice changes cleanly without false course diffs', () => {
    const sample = SAMPLE_PAIRS.find((s) => s.id === 'sample-revised')!;
    const result = compareNotices(
      { text: sample.noticeA.text, sourceName: 'Rev 1', pageCount: 2 },
      { text: sample.noticeB.text, sourceName: 'Rev 2', pageCount: 2 }
    );

    assert.equal(result.mode, 'full_revised_notice');
    assert.equal(result.summary.modified, 2, 'Expected room move and deadline change');
    assert.equal(result.summary.added, 1, 'Expected one added instruction');
    assert.equal(result.summary.removed, 1, 'Expected optional workshop removed');
    assert.equal(result.summary.unchanged, 1, 'Expected printed attendance line unchanged');

    const cs204 = result.items.find((i) => i.title.includes('CS204'));
    assert.ok(cs204);
    assert.deepEqual(
      cs204.fieldDiffs.filter((f) => f.status !== 'unchanged').map((f) => [f.field, f.before, f.after]),
      [['room', 'Room 204', 'Room 308']],
      'Only Room / Venue should change for CS204'
    );

    const added = result.items.find((i) => i.type === 'added');
    assert.ok(added);
    assert.equal(added.evidenceB?.pageNumber, 2);
    assert.equal(added.fieldDiffs.filter((f) => f.field === 'course').length, 0, 'Added instruction must have no fake course');
  });

  it('holds ambiguous duplicate candidates in pending review and NEVER marks them preserved', () => {
    const sample = SAMPLE_PAIRS.find((s) => s.id === 'sample-ambiguous')!;
    const result = compareNotices(
      { text: sample.noticeA.text },
      { text: sample.noticeB.text }
    );

    assert.equal(result.summary.needsReview, 1);
    assert.equal(result.summary.corrections, 0);
    assert.equal(result.summary.preserved, 0, 'Ambiguous candidates must NOT be marked preserved');
    assert.equal(result.summary.unchanged, 0, 'Ambiguous candidates must NOT be counted as unchanged');
    assert.equal(result.summary.removed, 0);

    const reviewItem = result.items.find((i) => i.type === 'needs_review');
    assert.ok(reviewItem);
    assert.doesNotMatch(reviewItem.title, /^to Lab$/i);
    assert.equal(reviewItem.candidateEvidencesA?.length, 2, 'Both ambiguous candidates must be attached');
    assert.match(result.modeDescription, /held in pending review/i);

    // Ensure an UNRELATED third row can still be preserved without releasing ambiguous candidates
    const withUnrelated = compareNotices(
      {
        text: `Group 1 Chemistry Lab, Friday 10:00, Lab A.
Group 2 Chemistry Lab, Friday 14:00, Lab C.
Assignment deadline 15 January.`,
      },
      { text: sample.noticeB.text }
    );
    assert.equal(withUnrelated.summary.needsReview, 1);
    assert.equal(withUnrelated.summary.preserved, 1, 'Only unrelated Assignment deadline row is preserved');
    assert.equal(withUnrelated.items.find((i) => i.type === 'preserved')?.title, 'Assignment deadline 15 January.');
  });

  it('flags correction cue without explicit revised value as needs_review', () => {
    const result = compareNotices(
      { text: 'Group 2 Python Lab, Friday 10:00, Lab A.' },
      { text: 'Correction: Friday Group 2 Python Lab details will be updated soon.' }
    );

    assert.equal(result.summary.needsReview, 1);
    assert.equal(result.summary.corrections, 0);
    const review = result.items.find((i) => i.type === 'needs_review');
    assert.ok(review);
    assert.match(review.summary, /explicit revised value/i);
  });

  it('handles empty inputs and unstructured text gracefully', () => {
    assert.equal(compareNotices({ text: '' }, { text: '   ' }).mode, 'empty_input');
    assert.equal(compareNotices({ text: 'Group 1 lab, Monday 09:00, Lab A.' }, { text: '' }).mode, 'empty_input');

    const unstruct = compareNotices(
      { text: 'Uniform dress code is optional on casual days.\nLibrary closes early on festival eve.' },
      { text: 'Uniform dress code is optional on casual days.\nLibrary remains open until evening on festival eve.' }
    );
    assert.equal(unstruct.mode, 'unstructured_lines');
    assert.equal(unstruct.summary.hasSupportedFields, false);
    assert.ok(unstruct.warnings.length > 0);
    assert.equal(unstruct.summary.unchanged, 1);
  });

  it('safeguards very large clause counts with an honest warning', () => {
    const manyLines = Array.from(
      { length: 450 },
      (_, i) => `Group ${i + 1} Python Lab, Monday 09:00, Lab A.`
    ).join('\n');
    const result = compareNotices(
      { text: manyLines },
      { text: 'Correction: Group 1 Python Lab moves to Lab B; all other details unchanged.' }
    );
    assert.ok(
      result.warnings.some((w) => /first 400/i.test(w)),
      'Expected clause-cap warning for >400 clauses'
    );
    assert.ok(result.clausesA.length <= 400);
  });

  it('preserves multi-page provenance and extracts real binary PDFs via pdfjs-dist', async () => {
    const pdfA = buildMinimalPdfBuffer([
      'Semester notice header for all students.',
      'Group 4 Physics Lab, Thursday 14:00, Lab D.',
      'Project submission deadline 20 February.',
    ]);
    const pdfB = buildMinimalPdfBuffer([
      'General announcement.',
      'Correction: Group 4 Physics Lab moves to Lab E; all other details unchanged.',
    ]);

    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const readPages = async (bytes: Uint8Array) => {
      const task = pdfjs.getDocument({ data: bytes, verbosity: 0 });
      try {
        const doc = await task.promise;
        const pages = [];
        for (let p = 1; p <= doc.numPages; p++) {
          const page = await doc.getPage(p);
          const content = await page.getTextContent();
          const text = content.items
            .map((it) => ('str' in it ? it.str : ''))
            .join(' ')
            .trim();
          pages.push({ pageNumber: p, text });
          page.cleanup();
        }
        return { pages, pageCount: doc.numPages };
      } finally {
        await task.destroy();
      }
    };

    const docA = await readPages(pdfA);
    const docB = await readPages(pdfB);
    assert.equal(docA.pageCount, 3);
    assert.equal(docB.pageCount, 2);

    const result = compareNotices(
      { sourceName: 'Schedule-A.pdf', text: '', pages: docA.pages, pageCount: docA.pageCount },
      { sourceName: 'Correction-B.pdf', text: '', pages: docB.pages, pageCount: docB.pageCount }
    );
    const corr = result.items.find((i) => i.type === 'correction');
    assert.ok(corr);
    assert.equal(corr.evidenceA?.pageNumber, 2);
    assert.equal(corr.evidenceB?.pageNumber, 2);
    assert.equal(corr.fieldDiffs.filter((f) => f.status !== 'unchanged')[0]?.before, 'Lab D');
    assert.equal(corr.fieldDiffs.filter((f) => f.status !== 'unchanged')[0]?.after, 'Lab E');

    // Blank / image-only PDF has zero extracted text
    const blankPdf = buildMinimalPdfBuffer(['']);
    const blankDoc = await readPages(blankPdf);
    assert.equal(blankDoc.pages[0].text.length, 0);
  });

  it('escapes RFC-4180 CSV and neutralizes spreadsheet formula injection', () => {
    assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
    assert.equal(escapeCsvCell('  =SUM(A1:A2)'), `'=SUM(A1:A2)`);
    assert.equal(escapeCsvCell('+1+2'), `'+1+2`);
    assert.equal(escapeCsvCell('-2+3'), `'-2+3`);
    assert.equal(escapeCsvCell('@SUM(A1)'), `'@SUM(A1)`);
    assert.equal(escapeCsvCell('Room 204, "Main"'), '"Room 204, ""Main"""');

    const sample = SAMPLE_PAIRS.find((s) => s.id === 'sample-ambiguous')!;
    const ambigResult = compareNotices(
      { text: sample.noticeA.text, sourceName: 'A.txt', pageCount: 1 },
      { text: sample.noticeB.text, sourceName: 'B.txt', pageCount: 1 }
    );
    const csv = formatResultAsCsv(ambigResult);
    assert.match(csv, /Group 1 Chemistry Lab/);
    assert.match(csv, /Group 2 Chemistry Lab/);
    const txt = formatSummaryAsText(ambigResult);
    assert.match(txt, /not confirmed preserved/i);
  });
});

describe('Regression: exact lookup and page-specific evidence', () => {
  it('does not match Group 3, CS101 or Room 20 as prefixes of longer entities', () => {
    const text = 'Group 31 Physics Lab, Friday 10:00, Room 204, CS101A.';
    const result = compareNotices({ text }, { text });
    for (const query of ['Group 3', 'CS101', 'Room 20']) {
      assert.equal(lookupEntity(result, query).status, 'not_stated');
    }
    assert.equal(lookupEntity(result, 'Group   31').status, 'found_both');
    assert.equal(lookupEntity(result, 'CS101A').status, 'found_both');
    assert.equal(lookupEntity(result, 'Room 204').status, 'found_both');
  });

  it('matches normalized identical text with different clause segmentation using real B pages', () => {
    const result = compareNotices(
      { text: '[Page 1]\nGroup 1 Lab Monday 10:00;\n[Page 2]\nRoom 204.' },
      { text: 'Group 1 Lab Monday 10:00 Room 204.' }
    );
    assert.equal(result.mode, 'identical_notices');
    assert.equal(result.noticeAPageCount, 2);
    assert.equal(result.noticeBPageCount, 1);
    assert.equal(result.items.length, 2);
    assert.ok(result.items.every(i => i.evidenceB?.side === 'B' && i.evidenceB.pageNumber === 1));
    assert.equal(result.items[1].evidenceA?.pageNumber, 2);
    assert.match(result.items[1].evidenceB?.text ?? '', /Room 204/);
    assert.doesNotMatch(formatSummaryAsText(result), /Notice B \(p\. 2\)/);
  });

  it('omits B citation if a single A clause spans multiple B pages', () => {
    const result = compareNotices(
      { text: 'Group 1 Lab Monday 10:00 Room 204.' },
      { text: '[Page 1]\nGroup 1 Lab Monday 10:00;\n[Page 2]\nRoom 204.' }
    );
    assert.equal(result.mode, 'identical_notices');
    assert.equal(result.items[0].evidenceB, undefined);
    assert.match(result.items[0].rationale, /no single Notice B excerpt/);
  });

  it('does not assert identical notices on truncated clause collections', () => {
    const common = Array.from({ length: 400 }, (_, i) => `Group ${i+1} Physics Lab.`).join('\n');
    const result = compareNotices({ text: common + '\nNotice: absent from B.' }, { text: common + '\nNotice: absent from A.' });
    assert.notEqual(result.mode, 'identical_notices');
    assert.ok(result.warnings.length > 0);
  });
});
