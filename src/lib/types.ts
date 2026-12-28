export type SourceKind = 'paste' | 'txt' | 'pdf' | 'sample';

export interface NoticePage {
  pageNumber: number;
  text: string;
}

export interface NoticeInput {
  text: string;
  pages?: NoticePage[];
  sourceName?: string;
  sourceKind?: SourceKind;
  pageCount?: number;
}

export type FieldKind =
  | 'group'
  | 'course'
  | 'day'
  | 'date'
  | 'time'
  | 'room'
  | 'deadline';

export interface ExtractedFields {
  group: string[];
  course: string[];
  day: string[];
  date: string[];
  time: string[];
  room: string[];
  deadline: string[];
}

export interface NoticeClause {
  id: string;
  side: 'A' | 'B';
  pageNumber: number;
  lineIndex: number;
  rawText: string;
  normalizedText: string;
  fields: ExtractedFields;
  hasAnyField: boolean;
  isCorrectionCue: boolean;
  isPreservationCue: boolean;
  isReplacementCue: boolean;
  targetRoomMove?: {
    from?: string;
    to: string;
  };
  targetDeadlineMove?: {
    from?: string;
    to: string;
  };
  targetTimeMove?: {
    from?: string;
    to: string;
  };
  targetDateMove?: {
    from?: string;
    to: string;
  };
}

export type ChangeType =
  | 'correction'
  | 'modified'
  | 'added'
  | 'removed'
  | 'preserved'
  | 'unchanged'
  | 'needs_review';

export type ChangeOrigin = 'source_stated' | 'chronological_diff' | 'preservation_clause' | 'review_required';

export type ChangeCategory =
  | 'room_venue'
  | 'date_deadline'
  | 'time'
  | 'group'
  | 'instruction'
  | 'general';

export interface FieldDiff {
  field: FieldKind;
  label: string;
  status: 'changed' | 'unchanged' | 'added' | 'removed' | 'unstated';
  before?: string;
  after?: string;
}

export interface EvidenceExcerpt {
  side: 'A' | 'B';
  text: string;
  pageNumber: number | null;
  sourceName: string;
}

export interface DiffItem {
  id: string;
  type: ChangeType;
  origin: ChangeOrigin;
  category: ChangeCategory;
  title: string;
  summary: string;
  rationale: string;
  fieldDiffs: FieldDiff[];
  evidenceA?: EvidenceExcerpt;
  evidenceB?: EvidenceExcerpt;
  /** Multiple candidate rows from Notice A when matching is ambiguous (pending review) */
  candidateEvidencesA?: EvidenceExcerpt[];
  ambiguityNote?: string;
  /** Optional raw tokens useful for search and lookup */
  searchText: string;
}

export type ComparisonMode =
  | 'abbreviated_correction'
  | 'full_revised_notice'
  | 'identical_notices'
  | 'unstructured_lines'
  | 'empty_input';

export interface ComparisonSummary {
  totalItems: number;
  corrections: number;
  modified: number;
  added: number;
  removed: number;
  preserved: number;
  unchanged: number;
  needsReview: number;
  hasSupportedFields: boolean;
  preservationClauseText?: string;
  correctionCueDetected: boolean;
}

export interface ComparisonResult {
  mode: ComparisonMode;
  modeLabel: string;
  modeDescription: string;
  noticeAName: string;
  noticeBName: string;
  noticeAPageCount: number;
  noticeBPageCount: number;
  items: DiffItem[];
  summary: ComparisonSummary;
  warnings: string[];
  clausesA: NoticeClause[];
  clausesB: NoticeClause[];
  detectedGroups: string[];
  comparedAtIso: string;
}

export interface EntityLookupResult {
  query: string;
  foundInA: EvidenceExcerpt[];
  foundInB: EvidenceExcerpt[];
  relatedDiffItems: DiffItem[];
  status: 'found_both' | 'found_a_only' | 'found_b_only' | 'not_stated';
  message: string;
}

export interface SampleNoticePair {
  id: string;
  label: string;
  subtitle: string;
  description: string;
  suggestedLookup?: string;
  noticeA: {
    sourceName: string;
    pageCount: number;
    text: string;
  };
  noticeB: {
    sourceName: string;
    pageCount: number;
    text: string;
  };
}
