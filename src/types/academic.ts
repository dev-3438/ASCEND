import type { EducationLevel } from './player';

/**
 * Academics domain models (Phase 3.1).
 * Relational-ready: every entity carries playerId + its parent foreign key
 * (termId / subjectId) and ISO timestamps, so these map 1:1 to tables.
 * Levels/XP are deliberately NOT here — progression lives in Phase 2.
 */

export type { EducationLevel };

export type ProgramStructure = 'semester' | 'annual' | 'custom';

export interface EducationProfile {
  id: string;
  playerId: string;
  educationLevel: EducationLevel;
  institutionName: string;
  universityOrBoard: string;
  courseName: string;
  /** Free text (B.Tech, B.Sc, custom…) — never an assumed enum. */
  degreeType: string;
  branch: string;
  admissionYear: number | null;
  expectedGraduationYear: number | null;
  currentAcademicYear: string;
  currentTermLabel: string;
  gradingSchemeId: string;
  programStructure: ProgramStructure;
  /** Total terms in the whole program, when the student knows it. */
  totalProgramTerms: number | null;
  /** Total credits required to complete the program, when known. */
  requiredCreditsTotal: number | null;
  totalProgramDuration: string;
  createdAt: string;
  updatedAt: string;
}

export type TermStatus = 'upcoming' | 'ongoing' | 'completed';
export type ResultStatus = 'not-calculated' | 'provisional' | 'final';

export interface AcademicTerm {
  id: string;
  playerId: string;
  name: string;
  academicYearLabel: string;
  termNumber: number | null;
  /** YYYY-MM-DD or null. Dates never auto-complete a term. */
  startDate: string | null;
  endDate: string | null;
  status: TermStatus;
  /**
   * Finalized calculation captured when the term was completed (or when
   * explicitly recalculated). Live edits never mutate it silently.
   */
  resultSnapshot: AcademicResult | null;
  createdAt: string;
  updatedAt: string;
}

export type SubjectType = 'theory' | 'practical' | 'lab' | 'project' | 'elective' | 'other';
export type SubjectStatus = 'not-started' | 'ongoing' | 'completed' | 'failed' | 'withdrawn';

export type AssessmentKind = 'internal' | 'external' | 'practical' | 'assignment' | 'project' | 'custom';
export type AssessmentStatus = 'not-entered' | 'entered' | 'final';

export interface AssessmentComponent {
  id: string;
  name: string;
  kind: AssessmentKind;
  maxMarks: number;
  /** Null means "not entered" — never treated as zero. */
  obtainedMarks: number | null;
  /** Optional weightage percentage (0–100) for display/validation only. */
  weightage: number | null;
  /** YYYY-MM-DD or null. */
  date: string | null;
  status: AssessmentStatus;
}

export interface AcademicSubject {
  id: string;
  playerId: string;
  termId: string;
  name: string;
  code: string;
  type: SubjectType;
  credits: number;
  status: SubjectStatus;
  assessments: AssessmentComponent[];
  notes: string;
  /** True when this is a repeat/backlog attempt of an earlier subject. */
  isRepeatAttempt: boolean;
  /** User explicitly finalized marks (gates SGPA "final" + XP reward). */
  marksFinalized: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GradeBand {
  /** Inclusive lower threshold (effective upper bound is the next band's min). */
  minPercentage: number;
  /** Inclusive display maximum (e.g. 89 for an 80–89 band). */
  maxPercentage: number;
  label: string;
  gradePoints: number | null;
  pass: boolean;
}

export type RoundingMode = 'half-up' | 'truncate' | 'ceiling';
export type RepeatPolicy = 'latest-only' | 'best-only' | 'all-attempts';

export interface SgpaRules {
  includeFailed: boolean;
  includeWithdrawn: boolean;
  includeNonCredit: boolean;
  repeatPolicy: RepeatPolicy;
}

export type GradingSchemeKind = 'grade-points' | 'percentage';

export interface GradingScheme {
  id: string;
  name: string;
  description: string;
  kind: GradingSchemeKind;
  bands: GradeBand[];
  roundingDecimals: number;
  roundingMode: RoundingMode;
  /** Configurable CGPA→percentage conversion; null = no conversion defined. */
  cgpaToPercentageMultiplier: number | null;
  cgpaToPercentageOffset: number;
  rules: SgpaRules;
  isPreset: boolean;
}

/** Immutable calculation captured at term completion / explicit recalculation. */
export interface AcademicResult {
  termId: string;
  schemeId: string;
  sgpa: number | null;
  sgpaRaw: number | null;
  percentage: number | null;
  creditsEarned: number;
  creditsAttempted: number;
  creditsIncluded: number;
  calculatedAt: string;
}

export type AcademicHistoryEventType =
  | 'profile-created'
  | 'profile-updated'
  | 'term-created'
  | 'term-updated'
  | 'term-completed'
  | 'term-reopened'
  | 'term-deleted'
  | 'subject-created'
  | 'subject-updated'
  | 'subject-deleted'
  | 'marks-entered'
  | 'marks-corrected'
  | 'marks-finalized'
  | 'marks-unfinalized'
  | 'grade-updated'
  | 'scheme-created'
  | 'scheme-updated'
  | 'scheme-activated'
  | 'scheme-deleted';

export interface AcademicHistoryEvent {
  id: string;
  playerId: string;
  type: AcademicHistoryEventType;
  title: string;
  description: string;
  entityType: 'profile' | 'term' | 'subject' | 'scheme' | 'marks';
  entityId: string | null;
  createdAt: string;
}

/* ------------------------- Form input shapes ------------------------- */

export interface EducationProfileInput {
  educationLevel: EducationLevel;
  institutionName: string;
  universityOrBoard: string;
  courseName: string;
  degreeType: string;
  branch: string;
  admissionYear: string;
  expectedGraduationYear: string;
  currentAcademicYear: string;
  currentTermLabel: string;
  gradingSchemeId: string;
  programStructure: ProgramStructure;
  totalProgramTerms: string;
  requiredCreditsTotal: string;
  totalProgramDuration: string;
}

export interface TermInput {
  name: string;
  academicYearLabel: string;
  termNumber: string;
  startDate: string;
  endDate: string;
  status: TermStatus;
}

export interface AssessmentInput {
  id?: string;
  name: string;
  kind: AssessmentKind;
  maxMarks: string;
  obtainedMarks: string;
  weightage: string;
  date: string;
  status: AssessmentStatus;
}

export interface SubjectInput {
  termId: string;
  name: string;
  code: string;
  type: SubjectType;
  credits: string;
  status: SubjectStatus;
  notes: string;
  isRepeatAttempt: boolean;
  includeInternal: boolean;
  internalMax: string;
  includeExternal: boolean;
  externalMax: string;
  includePractical: boolean;
  practicalMax: string;
  includeProject: boolean;
  projectMax: string;
}
