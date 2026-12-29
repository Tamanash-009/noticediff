import type {
  ChangeCategory,
  ComparisonMode,
  ComparisonResult,
  DiffItem,
  EntityLookupResult,
  EvidenceExcerpt,
  ExtractedFields,
  FieldDiff,
  FieldKind,
  NoticeClause,
  NoticeInput,
  NoticePage,
} from './types.ts';

const DAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Sept',
  'Oct',
  'Nov',
  'Dec',
];

const FIELD_LABELS: Record<FieldKind, string> = {
  group: 'Group / Batch',
  course: 'Course / Activity',
  day: 'Day',
  date: 'Date',
  time: 'Time',
  room: 'Room / Venue',
  deadline: 'Deadline',
};

const STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'and',
  'or',
  'of',
  'to',
  'in',
  'on',
  'at',
  'for',
  'by',
  'is',
  'are',
  'was',
  'be',
  'has',
  'have',
  'will',
  'now',
  'that',
  'this',
  'with',
  'from',
  'as',
  'all',
  'other',
  'details',
  'unchanged',
  'remains',
  'remain',
  'same',
  'notice',
  'correction',
  'corrigendum',
  'erratum',
  'update',
  'updated',
  'revised',
  'amended',
  'moves',
  'moved',
  'shifted',
  'changed',
  'please',
  'note',
  'students',
]);

function uniqueNormalized(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const cleaned = raw.trim().replace(/\s+/g, ' ').replace(/[.,;:]+$/, '');
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(cleaned);
    }
  }
  return out;
}

function normalizeWhitespace(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/[ \t]+/g, ' ').trim();
}

function normalizeForComparison(text: string): string {
  return normalizeWhitespace(text)
    .toLowerCase()
    .replace(/[“”"]/g, '')
    .replace(/[’‘]/g, "'")
    .replace(/[.,;:!?()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Split input into pages respecting explicit NoticePage[] metadata, form-feed
 * delimiters (\f), or [Page N] markers inserted by plain-text copies.
 */
export function splitIntoPages(input: NoticeInput): NoticePage[] {
  if (input.pages && input.pages.length > 0) {
    const filtered = input.pages
      .map((p) => ({
        pageNumber: p.pageNumber > 0 ? p.pageNumber : 1,
        text: p.text.replace(/\r\n/g, '\n').replace(/\r/g, '\n'),
      }))
      .filter((p) => p.text.trim().length > 0);
    if (filtered.length > 0) return filtered;
  }

  const raw = (input.text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!raw.trim()) return [];

  if (raw.includes('\f')) {
    return raw
      .split('\f')
      .map((text, idx) => ({ pageNumber: idx + 1, text }))
      .filter((p) => p.text.trim().length > 0);
  }

  // Support explicit "[Page N]" or "--- Page N ---" markers
  const markerRegex = /(?:^|\n)\s*(?:[-–—]{2,}\s*)?\[?\s*Page\s+(\d+)\s*\]?(?:\s*[-–—]{2,})?\s*(?=\n|$)/gi;
  const matches = [...raw.matchAll(markerRegex)];
  if (matches.length > 0) {
    const pages: NoticePage[] = [];
    for (let i = 0; i < matches.length; i++) {
      const m = matches[i];
      const pageNum = parseInt(m[1], 10) || i + 1;
      const start = (m.index ?? 0) + m[0].length;
      const end = i + 1 < matches.length ? (matches[i + 1].index ?? raw.length) : raw.length;
      const slice = raw.slice(start, end).trim();
      if (slice) {
        pages.push({ pageNumber: pageNum, text: slice });
      }
    }
    const prefix = raw.slice(0, matches[0].index ?? 0).trim();
    if (prefix) {
      pages.unshift({ pageNumber: 1, text: prefix });
    }
    if (pages.length > 0) return pages;
  }

  return [{ pageNumber: 1, text: raw }];
}

const PRESERVATION_REGEX =
  /\b(?:all\s+other\s+(?:details|entries|items|dates|timings|times|rooms|labs|schedules|arrangements|information)|remaining\s+(?:details|entries|schedule|labs|sessions)|everything\s+else|the\s+rest(?:\s+of\s+the\s+(?:schedule|notice))?)\s+(?:(?:remain|remains|stay|stays|are|is)\s+)?(?:unchanged|the\s+same|as\s+(?:before|previously\s+(?:notified|announced|scheduled)|stated|originally\s+scheduled))\b/i;

const CORRECTION_CUE_REGEX =
  /^\s*(?:correction|corrigendum|erratum|amendment|amended\s+notice|rectification|revision\s+note|update)\s*[:–—-]/i;

const INLINE_CORRECTION_REGEX =
  /\b(?:correction|corrigendum|erratum|amended|rectified|moves?\s+to|moved\s+to|shifted\s+to|relocated\s+to|rescheduled\s+to|postponed\s+to|extended\s+to|changed\s+(?:from\s+.+?\s+)?to|replaced\s+by|instead\s+of|now\s+(?:in|at|on))\b/i;

const REPLACEMENT_CUE_REGEX =
  /\b(?:moves?\s+to|moved\s+to|shifted\s+to|relocated\s+to|rescheduled\s+to|postponed\s+to|extended\s+to|changed\s+(?:from\s+.+?\s+)?to|replaced\s+by|instead\s+of)\b/i;

const DEADLINE_CUE_REGEX =
  /\b(?:deadline|due\s+date|due\s+on|due\s+by|last\s+date|submit\s+by|submission\s+(?:deadline|date|closes?)|closes?\s+on|no\s+later\s+than)\b/i;

/**
 * Splits a page's text into individual logical notice clauses (lines, bullets,
 * or sentence-level entries when multiple timetable rows share one line).
 * Splits off trailing preservation phrases like "; all other details unchanged."
 */
function segmentPageClauses(
  pageText: string,
  pageNumber: number,
  side: 'A' | 'B',
  startingIndex: number
): NoticeClause[] {
  const clauses: NoticeClause[] = [];
  let lineIdx = startingIndex;

  const rawLines = pageText
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, '').trim())
    .filter((line) => line.length > 0);

  for (const line of rawLines) {
    // Split semicolon-separated trailing preservation clause cleanly
    const parts = line
      .split(/\s*;\s*/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);

    for (const part of parts) {
      // Split multiple distinct sentences on ". " only when not an abbreviation
      const sentences = splitSentencesSafely(part);
      for (const sentence of sentences) {
        const cleaned = sentence.trim();
        if (!cleaned) continue;
        // Skip trivial divider lines
        if (/^[-_=*~]{3,}$/.test(cleaned)) continue;

        const isPreservation = PRESERVATION_REGEX.test(cleaned);
        const fields = extractFields(cleaned);
        const targetRoomMove = extractRoomMove(cleaned);
        const targetDeadlineMove = extractDeadlineMove(cleaned);
        const targetTimeMove = extractTimeMove(cleaned);
        const targetDateMove = extractDateMove(cleaned);

        const isCorrectionCue =
          CORRECTION_CUE_REGEX.test(cleaned) || INLINE_CORRECTION_REGEX.test(cleaned);
        const isReplacementCue = REPLACEMENT_CUE_REGEX.test(cleaned);

        const hasAnyField =
          fields.group.length > 0 ||
          fields.course.length > 0 ||
          fields.day.length > 0 ||
          fields.date.length > 0 ||
          fields.time.length > 0 ||
          fields.room.length > 0 ||
          fields.deadline.length > 0;

        clauses.push({
          id: `${side}-${pageNumber}-${lineIdx}`,
          side,
          pageNumber,
          lineIndex: lineIdx,
          rawText: cleaned,
          normalizedText: normalizeForComparison(cleaned),
          fields,
          hasAnyField,
          isCorrectionCue,
          isPreservationCue: isPreservation,
          isReplacementCue,
          targetRoomMove,
          targetDeadlineMove,
          targetTimeMove,
          targetDateMove,
        });
        lineIdx++;
      }
    }
  }

  return clauses;
}

function splitSentencesSafely(text: string): string[] {
  // Don't break if it looks like a single sentence without terminal period + capital
  const protectedText = text
    .replace(/\b(e\.g|i\.e|vs|Dr|Prof|Mr|Mrs|Ms|No|Sec|Dept|p|pp|Ref|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\./gi, '$1__DOT__')
    .replace(/(\d)\.(\d)/g, '$1__DOT__$2');

  const rawSplits = protectedText.split(/(?<=[.!?])\s+(?=[A-Z0-9])/);
  return rawSplits.map((s) => s.replace(/__DOT__/g, '.').trim()).filter(Boolean);
}

const MONTH_PATTERN = MONTH_NAMES.join('|');
const DAY_PATTERN = DAY_NAMES.join('|');

// Match real room/venue identifiers without falsely matching prose like "Lab details" or "Lab session".
const ROOM_ID_CORE =
  '(?:(?:Computer\\s+)?Lab(?:oratory)?\\s+(?:[A-Z]{1,3}(?:-[A-Z0-9]+)?|\\d+[A-Z]?)|(?:Lecture\\s+(?:Hall|Theatre|Theater)|Seminar\\s+Room|Room|Hall|Block|Building|Wing|LT|LH|CR)[-\\s]+(?:[A-Z]{1,3}(?:-[A-Z0-9]+)?|\\d+[A-Z]?|[A-Z]\\d+[A-Z]?)|Main\\s+Auditorium|Auditorium\\s+(?:[A-Z]|\\d+))';

const ROOM_PATTERN = new RegExp(`\\b(?:${ROOM_ID_CORE})\\b`, 'g');

const DATE_PATTERN = new RegExp(
  `\\b(?:\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTH_PATTERN})(?:\\s+\\d{4})?|(?:${MONTH_PATTERN})\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4})\\b`,
  'gi'
);

const TIME_PATTERN =
  /\b(?:(?:[01]?\d|2[0-3]):[0-5]\d(?:\s*(?:AM|PM|a\.m\.|p\.m\.))?(?:\s*(?:[-–—]|to)\s*(?:[01]?\d|2[0-3]):[0-5]\d(?:\s*(?:AM|PM|a\.m\.|p\.m\.))?)?|(?:1[0-2]|0?[1-9])\s*(?:AM|PM|a\.m\.|p\.m\.)(?:\s*(?:[-–—]|to)\s*(?:1[0-2]|0?[1-9])(?::[0-5]\d)?\s*(?:AM|PM|a\.m\.|p\.m\.))?)\b/gi;

const GROUP_PATTERN =
  /\b(?:Group|Batch|Section|Cohort|Tutorial\s+Group|Team)\s+(?:\d+[A-Z]?|[A-Z]\b)/gi;

// Course code regex must be case-sensitive and exclude venue prefixes like "Room 204", "Hall 101", "Block 201".
const COURSE_CODE_PATTERN = /\b([A-Z]{2,5})[-\s]?(\d{3}[A-Z]?)\b/g;

// Known non-course venue prefixes that can resemble course codes (e.g., "Room 204" or "HALL 101").
const NON_COURSE_CODE_PREFIXES = new Set([
  'ROOM',
  'RM',
  'HALL',
  'LH',
  'LT',
  'CR',
  'LAB',
  'BLDG',
  'BLOCK',
  'WING',
  'FLOOR',
  'FLR',
  'SEC',
  'PAGE',
  'PG',
  'NO',
  'REF',
  'EXT',
  'TEL',
  'PH',
  'PIN',
  'CODE',
  'ITEM',
  'ROW',
  'SEAT',
  'DESK',
  'SLOT',
  'GATE',
  'PORT',
  'UNIT',
  'PART',
  'YEAR',
]);

// Case-sensitive capitalized activity phrase: excludes lowercase prose/verbs/prepositions ("to Lab", "for practical").
const COURSE_ACTIVITY_PATTERN =
  /\b(?:(?:[A-Z][a-zA-Z0-9&+-]*\s+){0,2}(?:Python|Java|Chemistry|Physics|Biology|Algorithms|Data\s+Structures|Database(?:\s+Systems)?|Operating\s+Systems|Computer\s+Networks|Software\s+Engineering|LaTeX|Calculus|Linear\s+Algebra|Statistics|Economics|Electronics|Robotics|History|Literature|English|Mathematics|Math|Design|Architecture|Graphics|Security|AI|ML|Machine\s+Learning|Web|Programming|Coding)\s+(?:Lab|Laboratory|Workshop|Tutorial|Seminar|Exam|Examination|Midterm|Final|Viva|Lecture|Practical|Quiz|Class)?|(?:[A-Z][a-zA-Z&+]+(?:\s+[A-Z][a-zA-Z&+]+)?)\s+(?:Lab|Laboratory|Workshop|Tutorial|Seminar|Exam|Examination|Midterm|Final|Viva|Lecture|Practical))\b/g;

const COURSE_STOP_LEADING_WORDS = new Set([
  'to',
  'for',
  'from',
  'in',
  'on',
  'at',
  'by',
  'of',
  'with',
  'into',
  'and',
  'or',
  'the',
  'a',
  'an',
  'this',
  'that',
  'these',
  'those',
  'all',
  'other',
  'no',
  'not',
  'any',
  'each',
  'every',
  'some',
  'is',
  'are',
  'was',
  'were',
  'be',
  'will',
  'must',
  'should',
  'please',
  'bring',
  'attend',
  'moves',
  'moved',
  'move',
  'shifted',
  'changed',
  'optional',
  'mandatory',
  'required',
  'scheduled',
  'revised',
  'amended',
  'correction',
  'corrigendum',
  'update',
  'updated',
  'notice',
  'note',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
  'morning',
  'afternoon',
  'evening',
  'today',
  'tomorrow',
  'next',
  'last',
  'new',
  'old',
  'first',
  'second',
  'room',
  'hall',
  'block',
  'building',
  'wing',
  'seminar',
  'lecture',
  'computer',
  'practical',
]);

const COURSE_STOP_TRAILING_WORDS = new Set([
  'details',
  'detail',
  'verification',
  'attendance',
  'sheet',
  'schedule',
  'timing',
  'timings',
  'room',
  'venue',
  'session',
  'change',
  'changes',
  'moved',
  'moves',
]);

function maskSpans(text: string, patterns: RegExp[]): string {
  let masked = text;
  for (const raw of patterns) {
    const regex = new RegExp(raw.source, raw.flags.includes('g') ? raw.flags : `${raw.flags}g`);
    masked = masked.replace(regex, (m) => ' '.repeat(m.length));
  }
  return masked;
}

function cleanCourseCandidate(raw: string): string | null {
  let words = raw.trim().replace(/\s+/g, ' ').replace(/[.,;:]+$/, '').split(' ');
  while (words.length > 0 && COURSE_STOP_LEADING_WORDS.has(words[0].toLowerCase())) {
    words.shift();
  }
  while (words.length > 1 && COURSE_STOP_TRAILING_WORDS.has(words[words.length - 1].toLowerCase())) {
    words.pop();
  }
  if (words.length === 0) return null;

  const joined = words.join(' ');
  // Reject bare generic words without a subject qualifier
  if (
    /^(?:lab|laboratory|workshop|tutorial|seminar|exam|examination|midterm|final|viva|lecture|practical|quiz|class|group|batch|section|room|hall)$/i.test(
      joined
    )
  ) {
    return null;
  }
  // Reject single short lowercase words
  if (words.length === 1 && /^[a-z]+$/.test(joined)) {
    return null;
  }
  // Reject leading day/time/preposition phrasing that survived
  if (/^(?:Moves?|Shifted|Changed|Updated|Relocated|Postponed|Extended)\b/i.test(joined)) {
    return null;
  }
  return joined;
}

export function extractFields(text: string): ExtractedFields {
  const groups = uniqueNormalized(text.match(GROUP_PATTERN) ?? []);
  const days = uniqueNormalized(
    text.match(new RegExp(`\\b(?:${DAY_PATTERN})\\b`, 'gi')) ?? []
  );
  const dates = uniqueNormalized(text.match(DATE_PATTERN) ?? []);
  const times = uniqueNormalized(text.match(TIME_PATTERN) ?? []);
  const rooms = uniqueNormalized(
    (text.match(ROOM_PATTERN) ?? []).filter((r) => !/\b(?:TBD|TBA)\b/.test(r))
  );

  // Mask out already-identified non-course spans (groups, rooms, dates, times, days,
  // and destination phrases like "moves to Lab B") BEFORE extracting course/activity names.
  // This prevents destination rooms ("to Lab B"), venue codes ("Room 204"), and instruction
  // prose ("for practical verification") from contaminating Course / Activity.
  const maskedForCourses = maskSpans(text, [
    ROOM_PATTERN,
    GROUP_PATTERN,
    DATE_PATTERN,
    TIME_PATTERN,
    new RegExp(`\\b(?:${DAY_PATTERN})\\b`, 'gi'),
    // Mask explicit correction/move headers and "moves to ..." / "for practical ..." clauses
    /^\s*(?:Correction|Corrigendum|Erratum|Amendment|Update|Revision\s+note)\s*[:–—-]/gi,
    /\b(?:moves?|moved|shifted|relocated|rescheduled|changed|postponed|extended)\s+(?:from\s+\S+(?:\s+\S+)?\s+)?to\b/gi,
    /\bfor\s+(?:practical|exam|lab|submission|verification|attendance|reference|details)\b(?:\s+[a-z]+)?/gi,
  ]);

  const courseCandidates: string[] = [];

  // 1) Strict uppercase course codes (e.g. CS204, CS-101, MATH 210), excluding room prefixes.
  let maskedForActivities = maskedForCourses;
  for (const match of maskedForCourses.matchAll(COURSE_CODE_PATTERN)) {
    const prefix = match[1];
    if (NON_COURSE_CODE_PREFIXES.has(prefix.toUpperCase())) continue;
    const code = match[0].trim();
    courseCandidates.push(code);
    if (typeof match.index === 'number') {
      maskedForActivities =
        maskedForActivities.slice(0, match.index) +
        ' '.repeat(match[0].length) +
        maskedForActivities.slice(match.index + match[0].length);
    }
  }

  // 2) Capitalized subject + activity phrases (e.g. "Python Lab", "Algorithms Lab", "LaTeX Workshop").
  for (const match of maskedForActivities.matchAll(COURSE_ACTIVITY_PATTERN)) {
    const cleaned = cleanCourseCandidate(match[0]);
    if (cleaned) courseCandidates.push(cleaned);
  }

  // Also deduplicate if a course code/name overlaps exact substrings from noise
  const courses = uniqueNormalized(courseCandidates);

  // If the text explicitly mentions a deadline/due phrase with a date, capture it
  const deadlines: string[] = [];
  if (DEADLINE_CUE_REGEX.test(text) && dates.length > 0) {
    deadlines.push(...dates);
  }

  return {
    group: groups,
    course: courses,
    day: days,
    date: dates,
    time: times,
    room: rooms,
    deadline: uniqueNormalized(deadlines),
  };
}

function extractRoomMove(text: string): { from?: string; to: string } | undefined {
  const fromTo = text.match(
    new RegExp(`\\b[Ff]rom\\s+(${ROOM_ID_CORE})\\s+[Tt]o\\s+(${ROOM_ID_CORE})\\b`)
  );
  if (fromTo) {
    return { from: fromTo[1].trim(), to: fromTo[2].trim() };
  }

  const moveTo = text.match(
    new RegExp(
      `\\b(?:[Mm]oves?\\s+[Tt]o|[Mm]oved\\s+[Tt]o|[Ss]hifted\\s+[Tt]o|[Rr]elocated\\s+[Tt]o|[Nn]ow\\s+[Ii]n|[Hh]eld\\s+[Ii]n|[Cc]hanged\\s+[Tt]o)\\s+(${ROOM_ID_CORE})\\b`
    )
  );
  if (moveTo) {
    return { to: moveTo[1].trim() };
  }
  return undefined;
}

function extractDeadlineMove(text: string): { from?: string; to: string } | undefined {
  if (!DEADLINE_CUE_REGEX.test(text)) return undefined;
  const fromTo = text.match(
    new RegExp(
      `from\\s+(\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTH_PATTERN})(?:\\s+\\d{4})?|(?:${MONTH_PATTERN})\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?)\\s+to\\s+(\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTH_PATTERN})(?:\\s+\\d{4})?|(?:${MONTH_PATTERN})\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?)`,
      'i'
    )
  );
  if (fromTo) return { from: fromTo[1].trim(), to: fromTo[2].trim() };

  const extTo = text.match(
    new RegExp(
      `(?:extended|postponed|moved|shifted|changed|revised|now\\s+due)\\s+(?:to|by|until|on)\\s+(\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTH_PATTERN})(?:\\s+\\d{4})?|(?:${MONTH_PATTERN})\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?)`,
      'i'
    )
  );
  if (extTo) return { to: extTo[1].trim() };
  return undefined;
}

function extractTimeMove(text: string): { from?: string; to: string } | undefined {
  const fromTo = text.match(
    /\bfrom\s+((?:[01]?\d|2[0-3]):[0-5]\d(?:\s*(?:AM|PM))?)\s+to\s+((?:[01]?\d|2[0-3]):[0-5]\d(?:\s*(?:AM|PM))?)\b/i
  );
  if (fromTo) return { from: fromTo[1].trim(), to: fromTo[2].trim() };

  const moveTo = text.match(
    /\b(?:moved|shifted|rescheduled|changed|now)\s+(?:to|at)\s+((?:[01]?\d|2[0-3]):[0-5]\d(?:\s*(?:AM|PM))?)\b/i
  );
  if (moveTo) return { to: moveTo[1].trim() };
  return undefined;
}

function extractDateMove(text: string): { from?: string; to: string } | undefined {
  const fromTo = text.match(
    new RegExp(
      `from\\s+(\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTH_PATTERN})(?:\\s+\\d{4})?|(?:${MONTH_PATTERN})\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?)\\s+to\\s+(\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTH_PATTERN})(?:\\s+\\d{4})?|(?:${MONTH_PATTERN})\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?)`,
      'i'
    )
  );
  if (fromTo) return { from: fromTo[1].trim(), to: fromTo[2].trim() };

  const moveTo = text.match(
    new RegExp(
      `(?:moved|shifted|rescheduled|postponed|changed)\\s+to\\s+(\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTH_PATTERN})(?:\\s+\\d{4})?|(?:${MONTH_PATTERN})\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?)`,
      'i'
    )
  );
  if (moveTo) return { to: moveTo[1].trim() };
  return undefined;
}

function contentTokens(text: string): Set<string> {
  const tokens = normalizeForComparison(text)
    .split(' ')
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  return new Set(tokens);
}

function jaccardOverlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const token of a) {
    if (b.has(token)) shared++;
  }
  return shared / Math.min(a.size, b.size);
}

function hasOverlap(a: string[], b: string[]): boolean {
  const setB = new Set(b.map((x) => x.toLowerCase()));
  return a.some((x) => setB.has(x.toLowerCase()));
}

/**
 * Deterministic match score between an older clause A and a newer clause B.
 * Strong identity anchors: group, course, deadline intent, day, time.
 */
function scoreMatch(a: NoticeClause, b: NoticeClause): { score: number; reason: string[] } {
  if (a.normalizedText === b.normalizedText) {
    return { score: 100, reason: ['exact text match'] };
  }

  let score = 0;
  const reason: string[] = [];

  if (a.fields.group.length > 0 && b.fields.group.length > 0) {
    if (hasOverlap(a.fields.group, b.fields.group)) {
      score += 35;
      reason.push('same group');
    } else {
      // Explicitly conflicting groups strongly penalize matching
      score -= 40;
    }
  }

  if (a.fields.course.length > 0 && b.fields.course.length > 0) {
    if (hasOverlap(a.fields.course, b.fields.course)) {
      score += 30;
      reason.push('same course/activity');
    } else {
      // Check if one is a generic substring of the other (e.g. "Python Lab" vs "Lab")
      const aLower = a.fields.course.map((c) => c.toLowerCase());
      const bLower = b.fields.course.map((c) => c.toLowerCase());
      const partial = aLower.some((x) => bLower.some((y) => x.includes(y) || y.includes(x)));
      if (partial) {
        score += 18;
        reason.push('matching activity term');
      } else {
        score -= 20;
      }
    }
  }

  const aIsDeadline = DEADLINE_CUE_REGEX.test(a.rawText);
  const bIsDeadline = DEADLINE_CUE_REGEX.test(b.rawText);
  if (aIsDeadline && bIsDeadline) {
    score += 30;
    reason.push('deadline clause');
  } else if (aIsDeadline !== bIsDeadline && (a.fields.group.length === 0 || b.fields.group.length === 0)) {
    score -= 10;
  }

  if (a.fields.day.length > 0 && b.fields.day.length > 0) {
    if (hasOverlap(a.fields.day, b.fields.day)) {
      score += 20;
      reason.push('same day');
    } else if (!b.isReplacementCue && !a.fields.group.some((g) => b.fields.group.map((x) => x.toLowerCase()).includes(g.toLowerCase()))) {
      score -= 12;
    }
  }

  if (a.fields.time.length > 0 && b.fields.time.length > 0) {
    if (hasOverlap(a.fields.time, b.fields.time)) {
      score += 18;
      reason.push('same time');
    }
  }

  // If clause B explicitly names a room "from X to Y", reward matching A with room X
  if (b.targetRoomMove?.from && a.fields.room.some((r) => r.toLowerCase() === b.targetRoomMove!.from!.toLowerCase())) {
    score += 25;
    reason.push('matches source room');
  }

  if (b.targetDateMove?.from && a.fields.date.some((d) => d.toLowerCase() === b.targetDateMove!.from!.toLowerCase())) {
    score += 25;
    reason.push('matches source date');
  }

  if (b.targetDeadlineMove?.from && a.fields.deadline.some((d) => d.toLowerCase() === b.targetDeadlineMove!.from!.toLowerCase())) {
    score += 25;
    reason.push('matches source deadline');
  }

  // Check if B mentions a lab/activity token present in A (e.g. "Friday lab")
  const tokA = contentTokens(a.rawText);
  const tokB = contentTokens(b.rawText);
  const overlap = jaccardOverlap(tokA, tokB);
  if (overlap >= 0.5) {
    score += Math.round(overlap * 28);
    reason.push('shared phrasing');
  } else if (overlap >= 0.28) {
    score += Math.round(overlap * 14);
  }

  // When B mentions "lab" and A mentions "lab" on the same day, boost gently
  if (tokA.has('lab') && tokB.has('lab') && a.fields.day.length > 0 && hasOverlap(a.fields.day, b.fields.day)) {
    score += 12;
  }

  return { score, reason };
}

function buildEvidence(
  clause: NoticeClause,
  sourceName: string
): EvidenceExcerpt {
  return {
    side: clause.side,
    text: clause.rawText,
    pageNumber: clause.pageNumber,
    sourceName,
  };
}

function inferCategory(fieldDiffs: FieldDiff[], a?: NoticeClause, b?: NoticeClause): ChangeCategory {
  const changed = fieldDiffs.filter((f) => f.status === 'changed' || f.status === 'added' || f.status === 'removed');
  if (changed.some((f) => f.field === 'room')) return 'room_venue';
  if (changed.some((f) => f.field === 'deadline' || f.field === 'date' || f.field === 'day')) return 'date_deadline';
  if (changed.some((f) => f.field === 'time')) return 'time';
  if (changed.some((f) => f.field === 'group')) return 'group';

  const combinedText = `${a?.rawText ?? ''} ${b?.rawText ?? ''}`;
  if (/\b(?:bring|must|required|note|instruction|submit|laptop|id\s*card|calculator|arrive|wear|strictly|mandatory)\b/i.test(combinedText)) {
    return 'instruction';
  }
  if ((a?.fields.room.length ?? 0) > 0 || (b?.fields.room.length ?? 0) > 0) return 'room_venue';
  if ((a?.fields.deadline.length ?? 0) > 0 || (b?.fields.deadline.length ?? 0) > 0) return 'date_deadline';
  return 'general';
}

function computeFieldDiffs(
  a: NoticeClause,
  b: NoticeClause,
  isTargetedCorrection: boolean
): { fieldDiffs: FieldDiff[]; changedFields: FieldDiff[]; hasMeaningfulChange: boolean } {
  const fieldsToCheck: FieldKind[] = ['group', 'course', 'day', 'date', 'time', 'room', 'deadline'];
  const diffs: FieldDiff[] = [];

  for (const field of fieldsToCheck) {
    const valsA = a.fields[field];
    const valsB = b.fields[field];

    // Special handling for explicit targeted moves in Notice B
    if (field === 'room' && b.targetRoomMove) {
      const before = b.targetRoomMove.from ?? valsA[0];
      const after = b.targetRoomMove.to;
      if (before && before.toLowerCase() !== after.toLowerCase()) {
        diffs.push({ field, label: FIELD_LABELS[field], status: 'changed', before, after });
        continue;
      }
      if (!before && after) {
        diffs.push({ field, label: FIELD_LABELS[field], status: 'added', after });
        continue;
      }
    }

    if (field === 'deadline' && b.targetDeadlineMove) {
      const before = b.targetDeadlineMove.from ?? valsA[0];
      const after = b.targetDeadlineMove.to;
      if (before && before.toLowerCase() !== after.toLowerCase()) {
        diffs.push({ field, label: FIELD_LABELS[field], status: 'changed', before, after });
        continue;
      }
    }

    if (field === 'time' && b.targetTimeMove) {
      const before = b.targetTimeMove.from ?? valsA[0];
      const after = b.targetTimeMove.to;
      if (before && before.toLowerCase() !== after.toLowerCase()) {
        diffs.push({ field, label: FIELD_LABELS[field], status: 'changed', before, after });
        continue;
      }
    }

    if (field === 'date' && b.targetDateMove) {
      const before = b.targetDateMove.from ?? valsA[0];
      const after = b.targetDateMove.to;
      if (before && before.toLowerCase() !== after.toLowerCase()) {
        diffs.push({ field, label: FIELD_LABELS[field], status: 'changed', before, after });
        continue;
      }
    }

    if (valsA.length === 0 && valsB.length === 0) continue;

    const strA = valsA.join(', ');
    const strB = valsB.join(', ');

    if (valsA.length > 0 && valsB.length === 0) {
      // In a targeted correction (e.g. "Friday Group 2 Python Lab moves to Lab B"),
      // unmentioned time/deadline fields from Notice A are preserved, NOT deleted!
      if (isTargetedCorrection) {
        diffs.push({
          field,
          label: FIELD_LABELS[field],
          status: 'unchanged',
          before: strA,
          after: strA,
        });
      } else {
        diffs.push({ field, label: FIELD_LABELS[field], status: 'removed', before: strA });
      }
      continue;
    }

    if (valsA.length === 0 && valsB.length > 0) {
      diffs.push({ field, label: FIELD_LABELS[field], status: 'added', after: strB });
      continue;
    }

    if (strA.toLowerCase() === strB.toLowerCase()) {
      diffs.push({
        field,
        label: FIELD_LABELS[field],
        status: 'unchanged',
        before: strA,
        after: strB,
      });
    } else {
      diffs.push({
        field,
        label: FIELD_LABELS[field],
        status: 'changed',
        before: strA,
        after: strB,
      });
    }
  }

  const changedFields = diffs.filter(
    (d) => d.status === 'changed' || d.status === 'added' || d.status === 'removed'
  );
  return {
    fieldDiffs: diffs,
    changedFields,
    hasMeaningfulChange: changedFields.length > 0,
  };
}

function makeTitleFromClause(clause: NoticeClause, fallback: string): string {
  const parts: string[] = [];
  if (clause.fields.group.length > 0) parts.push(clause.fields.group[0]);
  if (clause.fields.course.length > 0) parts.push(clause.fields.course[0]);
  if (parts.length > 0) return parts.join(' — ');
  if (DEADLINE_CUE_REGEX.test(clause.rawText)) {
    const snippet = clause.rawText.replace(/^[-–—•*]\s*/, '').slice(0, 60);
    return snippet.length < clause.rawText.length ? `${snippet}…` : snippet;
  }
  const clean = clause.rawText
    .replace(/^(?:Correction|Corrigendum|Erratum|Amendment|Update|Note)\s*[:–—-]\s*/i, '')
    .trim();
  const trimmed = clean.slice(0, 64);
  return trimmed.length < clean.length ? `${trimmed}…` : trimmed || fallback;
}

function buildSummaryText(changedFields: FieldDiff[], unchangedFields: FieldDiff[]): string {
  const parts = changedFields.map((d) => {
    if (d.status === 'changed') return `${d.label}: ${d.before} → ${d.after}`;
    if (d.status === 'added') return `${d.label} added: ${d.after}`;
    return `${d.label} removed: ${d.before}`;
  });
  const kept = unchangedFields
    .filter((d) => d.field === 'day' || d.field === 'time')
    .map((d) => `${d.before}`);
  if (parts.length > 0 && kept.length > 0) {
    return `${parts.join('; ')} (${kept.join(' ')} unchanged)`;
  }
  return parts.join('; ');
}

function hasExplicitRevisedValue(clause: NoticeClause): boolean {
  if (
    clause.targetRoomMove ||
    clause.targetDeadlineMove ||
    clause.targetTimeMove ||
    clause.targetDateMove
  ) {
    return true;
  }
  return (
    clause.fields.room.length > 0 ||
    clause.fields.time.length > 0 ||
    clause.fields.date.length > 0 ||
    clause.fields.deadline.length > 0
  );
}

/**
 * Main deterministic reconciliation function.
 * Zero network calls, zero randomness, pure TypeScript.
 */
export function compareNotices(noticeA: NoticeInput, noticeB: NoticeInput): ComparisonResult {
  const sourceA = noticeA.sourceName?.trim() || 'Notice A';
  const sourceB = noticeB.sourceName?.trim() || 'Notice B';

  const pagesA = splitIntoPages(noticeA);
  const pagesB = splitIntoPages(noticeB);

  const pageCountA = Math.max(noticeA.pageCount ?? 0, pagesA.length, 0);
  const pageCountB = Math.max(noticeB.pageCount ?? 0, pagesB.length, 0);

  const clausesA: NoticeClause[] = [];
  let idxA = 0;
  for (const page of pagesA) {
    const segs = segmentPageClauses(page.text, page.pageNumber, 'A', idxA);
    clausesA.push(...segs);
    idxA += segs.length;
  }

  const clausesB: NoticeClause[] = [];
  let idxB = 0;
  for (const page of pagesB) {
    const segs = segmentPageClauses(page.text, page.pageNumber, 'B', idxB);
    clausesB.push(...segs);
    idxB += segs.length;
  }

  const warnings: string[] = [];
  const MAX_CLAUSES_PER_NOTICE = 400;

  if (clausesA.length > MAX_CLAUSES_PER_NOTICE) {
    warnings.push(
      `Notice A contained ${clausesA.length} clauses; only the first ${MAX_CLAUSES_PER_NOTICE} were reconciled to keep the browser responsive. Split large documents by section for full coverage.`
    );
    clausesA.length = MAX_CLAUSES_PER_NOTICE;
  }
  if (clausesB.length > MAX_CLAUSES_PER_NOTICE) {
    warnings.push(
      `Notice B contained ${clausesB.length} clauses; only the first ${MAX_CLAUSES_PER_NOTICE} were reconciled to keep the browser responsive. Split large documents by section for full coverage.`
    );
    clausesB.length = MAX_CLAUSES_PER_NOTICE;
  }

  const detectedGroups = uniqueNormalized([
    ...clausesA.flatMap((c) => c.fields.group),
    ...clausesB.flatMap((c) => c.fields.group),
  ]).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  if (clausesA.length === 0 || clausesB.length === 0) {
    return {
      mode: 'empty_input',
      modeLabel: 'Waiting for both notices',
      modeDescription:
        clausesA.length === 0 && clausesB.length === 0
          ? 'Add both Notice A (older) and Notice B (newer) to start reconciliation.'
          : clausesA.length === 0
            ? 'Notice A is empty. Paste text or upload a TXT/PDF file for Notice A.'
            : 'Notice B is empty. Paste text or upload a TXT/PDF file for Notice B.',
      noticeAName: sourceA,
      noticeBName: sourceB,
      noticeAPageCount: pageCountA,
      noticeBPageCount: pageCountB,
      items: [],
      summary: {
        totalItems: 0,
        corrections: 0,
        modified: 0,
        added: 0,
        removed: 0,
        preserved: 0,
        unchanged: 0,
        needsReview: 0,
        hasSupportedFields: false,
        correctionCueDetected: false,
      },
      warnings: [],
      clausesA,
      clausesB,
      detectedGroups,
      comparedAtIso: new Date().toISOString(),
    };
  }

  const normalizedFullA = clausesA.map(c => c.normalizedText).filter(Boolean).join(' ');
  const normalizedFullB = clausesB.map(c => c.normalizedText).filter(Boolean).join(' ');

  const preservationClausesB = clausesB.filter((c) => c.isPreservationCue);
  const preservationClauseText = preservationClausesB.map((c) => c.rawText).join('; ') || undefined;
  const activeClausesB = clausesB.filter((c) => !c.isPreservationCue);

  const anyCorrectionCueInB = clausesB.some(
    (c) => c.isCorrectionCue || c.isReplacementCue
  );

  const hasSupportedFields =
    clausesA.some((c) => c.hasAnyField) || clausesB.some((c) => c.hasAnyField);

  // Case 1: Identical notices
  if (normalizedFullA === normalizedFullB && warnings.length === 0) {
    // Equal normalized text may have different clause and page boundaries.
    // Align offsets in the normalized stream, not array indices. Only cite
    // a real B clause if it contains the entire corresponding A text.
    const spans = (clauses: NoticeClause[]) => {
      let offset = 0;
      return clauses.map((clause) => {
        if (!clause.normalizedText) return { clause, start: offset, end: offset };
        if (offset > 0) offset++;
        const start = offset;
        offset += clause.normalizedText.length;
        return { clause, start, end: offset };
      });
    };
    const spansB = spans(clausesB);
    const unchangedItems: DiffItem[] = spans(clausesA).map(({ clause: c, start, end }, idx) => {
      const matchingB = end > start
        ? spansB.find((span) => span.start <= start && span.end >= end && span.clause.normalizedText.includes(c.normalizedText))?.clause
        : undefined;
      return {
        id: `unchanged-${idx}`,
        type: 'unchanged',
        origin: 'chronological_diff',
        category: inferCategory([], c, matchingB),
        title: makeTitleFromClause(c, `Line ${idx + 1}`),
        summary: 'Identical in Notice A and Notice B.',
        rationale: matchingB
          ? 'Normalized text matches exactly between both versions.'
          : 'Normalized notice text matches, but clause boundaries differ; no single Notice B excerpt can be cited.',
        fieldDiffs: [],
        evidenceA: buildEvidence(c, sourceA),
        evidenceB: matchingB ? buildEvidence(matchingB, sourceB) : undefined,
        searchText: `${c.rawText} ${matchingB?.rawText ?? ''}`.toLowerCase(),
      };
    });

    return {
      mode: 'identical_notices',
      modeLabel: 'Identical notices',
      modeDescription:
        'No substantive text differences were detected between Notice A and Notice B.',
      noticeAName: sourceA,
      noticeBName: sourceB,
      noticeAPageCount: pageCountA,
      noticeBPageCount: pageCountB,
      items: unchangedItems,
      summary: {
        totalItems: unchangedItems.length,
        corrections: 0,
        modified: 0,
        added: 0,
        removed: 0,
        preserved: 0,
        unchanged: unchangedItems.length,
        needsReview: 0,
        hasSupportedFields,
        correctionCueDetected: anyCorrectionCueInB,
      },
      warnings,
      clausesA,
      clausesB,
      detectedGroups,
      comparedAtIso: new Date().toISOString(),
    };
  }

  // Detect abbreviated correction mode:
  // Triggered when Notice B has an explicit preservation clause OR
  // Notice B is significantly shorter with explicit correction/amendment language.
  const isAbbreviatedCorrection =
    preservationClausesB.length > 0 ||
    (anyCorrectionCueInB &&
      activeClausesB.length > 0 &&
      activeClausesB.length < clausesA.length &&
      clausesA.length >= 2);

  if (!hasSupportedFields) {
    warnings.push(
      'No supported structured fields (dates, times, rooms, deadlines, groups, or courses) were detected. Showing line-level reconciliation for manual verification.'
    );
  }

  const items: DiffItem[] = [];
  const matchedA = new Set<string>();
  const matchedB = new Set<string>();
  // Track Notice A clauses involved in an ambiguous match so they are NEVER
  // silently marked preserved, unchanged, or removed until the ambiguity is resolved.
  const ambiguousA = new Set<string>();

  // Step 1: Exact text matches first (deterministic, prevents duplicate-line ambiguity)
  const availableExactA = new Map<string, NoticeClause[]>();
  for (const a of clausesA) {
    const arr = availableExactA.get(a.normalizedText) ?? [];
    arr.push(a);
    availableExactA.set(a.normalizedText, arr);
  }

  for (const b of activeClausesB) {
    const bucket = availableExactA.get(b.normalizedText);
    if (bucket && bucket.length > 0) {
      const a = bucket.shift()!;
      matchedA.add(a.id);
      matchedB.add(b.id);
      items.push({
        id: `exact-${a.id}-${b.id}`,
        type: 'unchanged',
        origin: 'chronological_diff',
        category: inferCategory([], a, b),
        title: makeTitleFromClause(a, 'Unchanged entry'),
        summary: 'No change detected between Notice A and Notice B.',
        rationale: 'Exact clause text appears identically in both notices.',
        fieldDiffs: [],
        evidenceA: buildEvidence(a, sourceA),
        evidenceB: buildEvidence(b, sourceB),
        searchText: `${a.rawText} ${b.rawText}`.toLowerCase(),
      });
    }
  }

  // Step 2: Score remaining B clauses against remaining A clauses
  const remainingB = activeClausesB.filter((b) => !matchedB.has(b.id));

  for (const b of remainingB) {
    const remainingA = clausesA.filter((a) => !matchedA.has(a.id));

    const scored = remainingA
      .map((a) => ({ a, ...scoreMatch(a, b) }))
      .filter((entry) => entry.score >= 25)
      .sort((x, y) => y.score - x.score);

    // Check for ambiguous duplicate matches:
    // Two or more candidates in A with very close top scores (delta <= 6)
    const isAmbiguous =
      scored.length >= 2 && scored[0].score - scored[1].score <= 6;

    if (isAmbiguous) {
      matchedB.add(b.id);
      const topScore = scored[0].score;
      const candidates = scored
        .filter((entry) => topScore - entry.score <= 6)
        .slice(0, 5);
      for (const c of candidates) {
        ambiguousA.add(c.a.id);
      }
      const candidateEvidencesA = candidates.map((c) => buildEvidence(c.a, sourceA));
      const candidateLines = candidates
        .map((c) => `p.${c.a.pageNumber}: "${c.a.rawText}"`)
        .join(' | ');

      items.push({
        id: `ambig-${b.id}`,
        type: 'needs_review',
        origin: 'review_required',
        category: inferCategory([], candidates[0].a, b),
        title: makeTitleFromClause(b, 'Ambiguous match'),
        summary: `Multiple possible matches in Notice A (${candidates.length} candidates held pending review). Neither candidate is confirmed preserved until resolved.`,
        rationale:
          'Notice B could refer to more than one entry in Notice A with similar identifiers. NoticeDiff refuses to guess or mark ambiguous candidates as preserved.',
        ambiguityNote: `Pending Notice A candidates (${candidates.length}): ${candidateLines}`,
        fieldDiffs: [],
        evidenceA: buildEvidence(candidates[0].a, sourceA),
        evidenceB: buildEvidence(b, sourceB),
        candidateEvidencesA,
        searchText: `${b.rawText} ${candidates.map((c) => c.a.rawText).join(' ')}`.toLowerCase(),
      });
      continue;
    }

    if (scored.length > 0) {
      const best = scored[0];
      const a = best.a;
      matchedA.add(a.id);
      matchedB.add(b.id);

      const isSourceStatedCorrection = b.isCorrectionCue || b.isReplacementCue;
      const { fieldDiffs, changedFields, hasMeaningfulChange } = computeFieldDiffs(
        a,
        b,
        isSourceStatedCorrection || isAbbreviatedCorrection
      );

      // If B uses correction language but states no revised field or change, flag Needs review!
      if (isSourceStatedCorrection && !hasMeaningfulChange && !hasExplicitRevisedValue(b)) {
        items.push({
          id: `review-nofield-${b.id}`,
          type: 'needs_review',
          origin: 'review_required',
          category: inferCategory(fieldDiffs, a, b),
          title: makeTitleFromClause(a, 'Incomplete correction'),
          summary: 'Notice B references this item but does not state an explicit revised value.',
          rationale:
            'A correction/update cue was detected without a clear replacement date, time, room, or deadline. Verify manually against the original circular.',
          fieldDiffs,
          evidenceA: buildEvidence(a, sourceA),
          evidenceB: buildEvidence(b, sourceB),
          searchText: `${a.rawText} ${b.rawText}`.toLowerCase(),
        });
        continue;
      }

      if (hasMeaningfulChange) {
        const unchangedFields = fieldDiffs.filter((f) => f.status === 'unchanged');
        const type = isSourceStatedCorrection ? 'correction' : 'modified';
        const origin = isSourceStatedCorrection ? 'source_stated' : 'chronological_diff';
        const summary = buildSummaryText(changedFields, unchangedFields);

        items.push({
          id: `${type}-${a.id}-${b.id}`,
          type,
          origin,
          category: inferCategory(fieldDiffs, a, b),
          title: makeTitleFromClause(a, 'Updated entry'),
          summary: summary || 'Entry wording and details changed between Notice A and Notice B.',
          rationale: isSourceStatedCorrection
            ? `Notice B explicitly states a correction/amendment (${best.reason.join(', ') || 'matched entry'}).`
            : `Changed between Notice A and Notice B without explicit correction wording (${best.reason.join(', ') || 'matched entry'}).`,
          fieldDiffs,
          evidenceA: buildEvidence(a, sourceA),
          evidenceB: buildEvidence(b, sourceB),
          searchText: `${a.rawText} ${b.rawText} ${summary}`.toLowerCase(),
        });
      } else {
        // Wording changed slightly without structured field difference
        if (!hasSupportedFields) {
          items.push({
            id: `mod-line-${a.id}-${b.id}`,
            type: isSourceStatedCorrection ? 'correction' : 'modified',
            origin: isSourceStatedCorrection ? 'source_stated' : 'chronological_diff',
            category: inferCategory([], a, b),
            title: makeTitleFromClause(a, 'Revised line'),
            summary: 'Line text differs between Notice A and Notice B (no structured field extracted).',
            rationale: 'Matched by phrasing similarity; review exact wording side-by-side.',
            fieldDiffs: [],
            evidenceA: buildEvidence(a, sourceA),
            evidenceB: buildEvidence(b, sourceB),
            searchText: `${a.rawText} ${b.rawText}`.toLowerCase(),
          });
        } else {
          items.push({
            id: `review-wording-${a.id}-${b.id}`,
            type: 'needs_review',
            origin: 'review_required',
            category: inferCategory(fieldDiffs, a, b),
            title: makeTitleFromClause(a, 'Wording changed'),
            summary: 'Text differs from Notice A, though extracted fields appear unchanged.',
            rationale:
              'NoticeDiff matched these clauses but could not confirm whether the wording difference changes a requirement. Please compare excerpts.',
            fieldDiffs,
            evidenceA: buildEvidence(a, sourceA),
            evidenceB: buildEvidence(b, sourceB),
            searchText: `${a.rawText} ${b.rawText}`.toLowerCase(),
          });
        }
      }
      continue;
    }

    // No match in A:
    // If B explicitly reads like a correction/update without a match in A, flag Needs review!
    if (b.isCorrectionCue || b.isReplacementCue) {
      matchedB.add(b.id);
      items.push({
        id: `review-unmatched-${b.id}`,
        type: 'needs_review',
        origin: 'review_required',
        category: inferCategory([], undefined, b),
        title: makeTitleFromClause(b, 'Unmatched correction'),
        summary: hasExplicitRevisedValue(b)
          ? 'Correction cue detected in Notice B, but no matching row was found in Notice A.'
          : 'Correction cue detected without a matching Notice A row or explicit revised field.',
        rationale:
          'Check whether this refers to a differently worded row or a page missing from Notice A.',
        fieldDiffs: [],
        evidenceB: buildEvidence(b, sourceB),
        searchText: b.rawText.toLowerCase(),
      });
      continue;
    }

    // Ordinary addition in Notice B
    matchedB.add(b.id);
    const addedDiffs: FieldDiff[] = (['group', 'course', 'day', 'date', 'time', 'room', 'deadline'] as FieldKind[])
      .filter((f) => b.fields[f].length > 0)
      .map((f) => ({
        field: f,
        label: FIELD_LABELS[f],
        status: 'added' as const,
        after: b.fields[f].join(', '),
      }));

    items.push({
      id: `add-${b.id}`,
      type: 'added',
      origin: 'chronological_diff',
      category: inferCategory(addedDiffs, undefined, b),
      title: makeTitleFromClause(b, 'New entry'),
      summary: b.rawText,
      rationale: 'Present in Notice B with no matching clause in Notice A.',
      fieldDiffs: addedDiffs,
      evidenceB: buildEvidence(b, sourceB),
      searchText: b.rawText.toLowerCase(),
    });
  }

  // Step 3: Unmatched clauses from Notice A (excluding candidates held in ambiguous review)
  const unmatchedA = clausesA.filter((a) => !matchedA.has(a.id) && !ambiguousA.has(a.id));
  for (const a of unmatchedA) {
    if (isAbbreviatedCorrection) {
      // Do NOT treat an abbreviated correction as deletion of unchanged rows!
      const explicitlyPreserved = preservationClausesB.length > 0;
      const keptFields: FieldDiff[] = (['group', 'course', 'day', 'date', 'time', 'room', 'deadline'] as FieldKind[])
        .filter((f) => a.fields[f].length > 0)
        .map((f) => ({
          field: f,
          label: FIELD_LABELS[f],
          status: 'unchanged' as const,
          before: a.fields[f].join(', '),
          after: a.fields[f].join(', '),
        }));

      items.push({
        id: `preserved-${a.id}`,
        type: explicitlyPreserved ? 'preserved' : 'needs_review',
        origin: explicitlyPreserved ? 'preservation_clause' : 'review_required',
        category: inferCategory(keptFields, a, undefined),
        title: makeTitleFromClause(a, 'Preserved entry'),
        summary: explicitlyPreserved
          ? `Preserved from Notice A (${preservationClauseText}).`
          : 'Not restated in abbreviated correction notice — verify it remains active.',
        rationale: explicitlyPreserved
          ? 'Notice B is an abbreviated correction stating that other details remain unchanged, so this row is NOT treated as deleted.'
          : 'Notice B appears to be a targeted correction without restating all rows or explicitly confirming unchanged details.',
        fieldDiffs: keptFields,
        evidenceA: buildEvidence(a, sourceA),
        evidenceB: explicitlyPreserved
          ? buildEvidence(preservationClausesB[0], sourceB)
          : undefined,
        searchText: a.rawText.toLowerCase(),
      });
    } else {
      const removedFields: FieldDiff[] = (['group', 'course', 'day', 'date', 'time', 'room', 'deadline'] as FieldKind[])
        .filter((f) => a.fields[f].length > 0)
        .map((f) => ({
          field: f,
          label: FIELD_LABELS[f],
          status: 'removed' as const,
          before: a.fields[f].join(', '),
        }));

      items.push({
        id: `rem-${a.id}`,
        type: 'removed',
        origin: 'chronological_diff',
        category: inferCategory(removedFields, a, undefined),
        title: makeTitleFromClause(a, 'Removed entry'),
        summary: a.rawText,
        rationale: 'Present in Notice A, omitted from the full revised Notice B.',
        fieldDiffs: removedFields,
        evidenceA: buildEvidence(a, sourceA),
        searchText: a.rawText.toLowerCase(),
      });
    }
  }

  // Sort items so high-signal items appear first, preserved/unchanged at the bottom
  const order: Record<DiffItem['type'], number> = {
    correction: 0,
    modified: 1,
    needs_review: 2,
    added: 3,
    removed: 4,
    preserved: 5,
    unchanged: 6,
  };
  items.sort((x, y) => order[x.type] - order[y.type]);

  const summary = {
    totalItems: items.length,
    corrections: items.filter((i) => i.type === 'correction').length,
    modified: items.filter((i) => i.type === 'modified').length,
    added: items.filter((i) => i.type === 'added').length,
    removed: items.filter((i) => i.type === 'removed').length,
    preserved: items.filter((i) => i.type === 'preserved').length,
    unchanged: items.filter((i) => i.type === 'unchanged').length,
    needsReview: items.filter((i) => i.type === 'needs_review').length,
    hasSupportedFields,
    preservationClauseText,
    correctionCueDetected: anyCorrectionCueInB,
  };

  let mode: ComparisonMode;
  let modeLabel: string;
  let modeDescription: string;

  if (!hasSupportedFields) {
    mode = 'unstructured_lines';
    modeLabel = 'Line-level comparison';
    modeDescription =
      'No dates, times, rooms, deadlines, groups, or courses matched extraction rules. Changes are presented line by line for review.';
  } else if (isAbbreviatedCorrection) {
    mode = 'abbreviated_correction';
    modeLabel = 'Abbreviated correction detected';
    const hasAmbiguous = ambiguousA.size > 0;
    modeDescription = preservationClauseText
      ? hasAmbiguous
        ? `Notice B states "${preservationClauseText}", but ${ambiguousA.size} ambiguous Notice A row${ambiguousA.size === 1 ? ' is' : 's are'} held in pending review and cannot be confirmed preserved until resolved.`
        : `Notice B is a targeted correction stating "${preservationClauseText}". Unmentioned rows from Notice A are preserved, not deleted.`
      : 'Notice B appears to be a targeted correction referencing specific items rather than reprinting the full Notice A.';
  } else {
    mode = 'full_revised_notice';
    modeLabel = 'Full revised notice';
    modeDescription =
      'Both notices are compared as full versions. Items omitted from Notice B are reported as removed, and new items as added.';
  }

  return {
    mode,
    modeLabel,
    modeDescription,
    noticeAName: sourceA,
    noticeBName: sourceB,
    noticeAPageCount: pageCountA,
    noticeBPageCount: pageCountB,
    items,
    summary,
    warnings,
    clausesA,
    clausesB,
    detectedGroups,
    comparedAtIso: new Date().toISOString(),
  };
}

/**
 * Deterministic check to verify whether a specific term, group (e.g. "Group 3"),
 * room, or course appears in Notice A or Notice B. Never guesses or fabricates.
 */
export function lookupEntity(result: ComparisonResult, rawQuery: string): EntityLookupResult {
  const query = rawQuery.trim();
  if (!query) {
    return {
      query: '',
      foundInA: [],
      foundInB: [],
      relatedDiffItems: [],
      status: 'not_stated',
      message: 'Enter a group, room, course, or keyword to verify.',
    };
  }

  // Match complete Unicode terms, allowing whitespace differences but not
  // substring matches such as "Group 3" inside "Group 31" or "CS101A".
  const escaped = query.split(/\s+/u)
    .map((part) => part.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&'))
    .join('\\s+');
  const termRegex = new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, 'iu');
  const matchesClause = (c: NoticeClause) => termRegex.test(c.rawText);

  const foundInA = result.clausesA
    .filter(matchesClause)
    .map((c) => buildEvidence(c, result.noticeAName));

  const foundInB = result.clausesB
    .filter(matchesClause)
    .map((c) => buildEvidence(c, result.noticeBName));

  const relatedDiffItems = result.items.filter(
    (item) => termRegex.test(item.searchText) ||
      termRegex.test(item.title) || termRegex.test(item.summary)
  );

  if (foundInA.length === 0 && foundInB.length === 0) {
    return {
      query,
      foundInA: [],
      foundInB: [],
      relatedDiffItems: [],
      status: 'not_stated',
      message: `"${query}" is not stated in Notice A or Notice B.`,
    };
  }

  if (foundInA.length > 0 && foundInB.length > 0) {
    return {
      query,
      foundInA,
      foundInB,
      relatedDiffItems,
      status: 'found_both',
      message: `"${query}" appears in both Notice A (${foundInA.length}) and Notice B (${foundInB.length}).`,
    };
  }

  if (foundInA.length > 0) {
    return {
      query,
      foundInA,
      foundInB: [],
      relatedDiffItems,
      status: 'found_a_only',
      message: `"${query}" appears only in Notice A (${foundInA.length}) — not explicitly restated in Notice B.`,
    };
  }

  return {
    query,
    foundInA: [],
    foundInB,
    relatedDiffItems,
    status: 'found_b_only',
    message: `"${query}" appears only in Notice B (${foundInB.length}) — not found in Notice A.`,
  };
}
