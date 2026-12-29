import type {
  AcademicResult,
  AcademicSubject,
  AcademicTerm,
  GradeBand,
  GradingScheme,
  ResultStatus,
  RoundingMode,
} from '../types/academic';
import { validateAssessmentComponent } from './academicValidation';

/**
 * Pure grading engine (Phase 3.1). No React, no storage.
 *
 * Methodology (all configurable per scheme):
 * - Subject percentage = Σobtained / Σmax × 100 over assessment components.
 *   Missing marks are NEVER treated as zero: if any component is missing
 *   obtained marks (or invalid), the subject has no percentage yet.
 * - Grade lookup rounds the percentage per the scheme, then picks the band
 *   with the highest `minPercentage` ≤ percentage (bands are contiguous
 *   thresholds; `maxPercentage` is display metadata).
 * - SGPA = Σ(credits × gradePoints) / Σcredits over eligible subjects.
 * - CGPA = credit-weighted over eligible subjects across terms (never a
 *   plain average of SGPAs), with the scheme's repeat policy applied.
 * - CGPA→percentage uses the scheme's own multiplier/offset, never an
 *   assumed ×9.5.
 */

export function roundTo(value: number, decimals: number, mode: RoundingMode): number {
  const factor = 10 ** decimals;
  const scaled = value * factor;
  switch (mode) {
    case 'truncate':
      return Math.trunc(scaled) / factor;
    case 'ceiling':
      return Math.ceil(scaled) / factor;
    case 'half-up':
    default:
      // toFixed(10) cleans binary-float noise (e.g. 267.4999999) before rounding.
      return Math.round(Number(scaled.toFixed(10))) / factor;
  }
}

export interface SubjectTotals {
  obtained: number | null;
  max: number;
  complete: boolean;
  enteredCount: number;
  componentCount: number;
  errors: string[];
}

export function computeSubjectTotals(subject: AcademicSubject): SubjectTotals {
  const errors: string[] = [];
  for (const component of subject.assessments) {
    errors.push(...validateAssessmentComponent(component));
  }
  const max = subject.assessments.reduce((sum, c) => sum + Math.max(c.maxMarks, 0), 0);
  const enteredCount = subject.assessments.filter((c) => c.obtainedMarks !== null).length;
  const complete =
    subject.assessments.length > 0 &&
    errors.length === 0 &&
    max > 0 &&
    enteredCount === subject.assessments.length;
  const obtained = complete
    ? subject.assessments.reduce((sum, c) => sum + (c.obtainedMarks ?? 0), 0)
    : null;
  return { obtained, max, complete, enteredCount, componentCount: subject.assessments.length, errors };
}

export function mapGradeBand(percentage: number, scheme: GradingScheme): GradeBand | null {
  const sorted = [...scheme.bands].sort((a, b) => b.minPercentage - a.minPercentage);
  for (const band of sorted) {
    if (percentage >= band.minPercentage) return band;
  }
  return null;
}

export interface SubjectCalculation {
  subjectId: string;
  obtained: number | null;
  max: number;
  /** Rounded per scheme (display + grade lookup). Null when incomplete. */
  percentage: number | null;
  rawPercentage: number | null;
  grade: string | null;
  gradePoints: number | null;
  pass: boolean | null;
  credits: number;
  complete: boolean;
  marksFinalized: boolean;
  errors: string[];
}

export function getSubjectCalculation(
  subject: AcademicSubject,
  scheme: GradingScheme,
): SubjectCalculation {
  const totals = computeSubjectTotals(subject);
  const rawPercentage =
    totals.complete && totals.obtained !== null && totals.max > 0
      ? (totals.obtained / totals.max) * 100
      : null;
  const percentage =
    rawPercentage !== null ? roundTo(rawPercentage, scheme.roundingDecimals, scheme.roundingMode) : null;
  const band = percentage !== null ? mapGradeBand(percentage, scheme) : null;
  return {
    subjectId: subject.id,
    obtained: totals.obtained,
    max: totals.max,
    percentage,
    rawPercentage,
    grade: band?.label ?? null,
    gradePoints: band?.gradePoints ?? null,
    pass: band?.pass ?? null,
    credits: subject.credits,
    complete: totals.complete,
    marksFinalized: subject.marksFinalized,
    errors: totals.errors,
  };
}

export type ExclusionReason =
  | 'incomplete-marks'
  | 'invalid-marks'
  | 'non-credit'
  | 'withdrawn'
  | 'failed-excluded';

export interface ExcludedSubject {
  subjectId: string;
  reason: ExclusionReason;
}

export interface TermCalculation {
  termId: string;
  /** Rounded SGPA for grade-point schemes; null for percentage schemes. */
  sgpa: number | null;
  sgpaRaw: number | null;
  /** Aggregate marks percentage over complete subjects (rounded). */
  percentage: number | null;
  percentageRaw: number | null;
  creditsAttempted: number;
  creditsEarned: number;
  creditsIncluded: number;
  subjectCalculations: SubjectCalculation[];
  excluded: ExcludedSubject[];
  resultStatus: ResultStatus;
}

interface EligibilityOutcome {
  included: AcademicSubject[];
  excluded: ExcludedSubject[];
  /** Complete, credit-bearing subjects considered for attempted credits. */
  attempted: AcademicSubject[];
}

function evaluateEligibility(
  subjects: readonly AcademicSubject[],
  scheme: GradingScheme,
  calculations: ReadonlyMap<string, SubjectCalculation>,
): EligibilityOutcome {
  const included: AcademicSubject[] = [];
  const excluded: ExcludedSubject[] = [];
  const attempted: AcademicSubject[] = [];

  for (const subject of subjects) {
    const calc = calculations.get(subject.id);
    if (!calc) continue;
    if (calc.errors.length > 0) {
      excluded.push({ subjectId: subject.id, reason: 'invalid-marks' });
      continue;
    }
    if (!calc.complete) {
      excluded.push({ subjectId: subject.id, reason: 'incomplete-marks' });
      continue;
    }
    if (subject.credits <= 0) {
      if (!scheme.rules.includeNonCredit) {
        excluded.push({ subjectId: subject.id, reason: 'non-credit' });
        continue;
      }
      // Non-credit included: contributes 0 weight — listed but inert.
      included.push(subject);
      continue;
    }
    if (subject.status === 'withdrawn' && !scheme.rules.includeWithdrawn) {
      excluded.push({ subjectId: subject.id, reason: 'withdrawn' });
      continue;
    }
    attempted.push(subject);
    if (calc.pass === false && !scheme.rules.includeFailed) {
      excluded.push({ subjectId: subject.id, reason: 'failed-excluded' });
      continue;
    }
    included.push(subject);
  }
  return { included, excluded, attempted };
}

export function deriveResultStatus(
  term: Pick<AcademicTerm, 'status' | 'resultSnapshot'>,
  subjectsOfTerm: readonly AcademicSubject[],
  calculations: ReadonlyMap<string, SubjectCalculation>,
): ResultStatus {
  if (term.resultSnapshot) return 'final';
  const calculable = subjectsOfTerm.filter((s) => calculations.get(s.id)?.complete);
  if (calculable.length === 0) return 'not-calculated';
  const allFinalized = calculable.every((s) => s.marksFinalized);
  return term.status === 'completed' && allFinalized ? 'final' : 'provisional';
}

export function computeTermCalculation(
  term: AcademicTerm,
  subjectsOfTerm: readonly AcademicSubject[],
  scheme: GradingScheme,
): TermCalculation {
  const calculations = new Map<string, SubjectCalculation>();
  for (const subject of subjectsOfTerm) {
    calculations.set(subject.id, getSubjectCalculation(subject, scheme));
  }

  const { included, excluded, attempted } = evaluateEligibility(subjectsOfTerm, scheme, calculations);

  let weightedPoints = 0;
  let includedCredits = 0;
  for (const subject of included) {
    const calc = calculations.get(subject.id)!;
    const points = calc.gradePoints;
    if (points !== null) {
      weightedPoints += subject.credits * points;
      includedCredits += subject.credits;
    }
  }

  const creditsAttempted = attempted.reduce((sum, s) => sum + s.credits, 0);
  const creditsEarned = attempted.reduce(
    (sum, s) => sum + (calculations.get(s.id)?.pass ? s.credits : 0),
    0,
  );

  const sgpaRaw =
    scheme.kind === 'grade-points' && includedCredits > 0
      ? weightedPoints / includedCredits
      : null;

  const completeSubjects = subjectsOfTerm.filter((s) => calculations.get(s.id)?.complete);
  const obtainedSum = completeSubjects.reduce((sum, s) => sum + (calculations.get(s.id)?.obtained ?? 0), 0);
  const maxSum = completeSubjects.reduce((sum, s) => sum + (calculations.get(s.id)?.max ?? 0), 0);
  const percentageRaw = maxSum > 0 ? (obtainedSum / maxSum) * 100 : null;

  return {
    termId: term.id,
    sgpa: sgpaRaw !== null ? roundTo(sgpaRaw, scheme.roundingDecimals, scheme.roundingMode) : null,
    sgpaRaw,
    percentage:
      percentageRaw !== null
        ? roundTo(percentageRaw, scheme.roundingDecimals, scheme.roundingMode)
        : null,
    percentageRaw,
    creditsAttempted,
    creditsEarned,
    creditsIncluded: includedCredits,
    subjectCalculations: subjectsOfTerm.map((s) => calculations.get(s.id)!),
    excluded,
    resultStatus: deriveResultStatus(term, subjectsOfTerm, calculations),
  };
}

export interface CgpaResult {
  cgpa: number | null;
  cgpaRaw: number | null;
  /** Aggregate percentage over eligible subjects (percentage schemes). */
  percentage: number | null;
  percentageRaw: number | null;
  /** CGPA converted with the scheme's own formula; null when undefined. */
  convertedPercentage: number | null;
  creditsIncluded: number;
  creditsAttempted: number;
  creditsEarned: number;
  includedSubjectIds: string[];
}

export interface TermSubjectsEntry {
  term: AcademicTerm;
  subjects: AcademicSubject[];
}

function repeatKey(subject: AcademicSubject): string {
  const key = (subject.code.trim() || subject.name.trim()).toLowerCase();
  return key.replace(/\s+/g, ' ');
}

interface CandidateResult {
  subject: AcademicSubject;
  calc: SubjectCalculation;
  termIndex: number;
  order: number;
}

function selectByRepeatPolicy(
  candidates: CandidateResult[],
  scheme: GradingScheme,
): CandidateResult[] {
  if (scheme.rules.repeatPolicy === 'all-attempts') return candidates;
  const groups = new Map<string, CandidateResult[]>();
  for (const candidate of candidates) {
    const key = repeatKey(candidate.subject);
    const group = groups.get(key) ?? [];
    group.push(candidate);
    groups.set(key, group);
  }
  const selected: CandidateResult[] = [];
  for (const group of groups.values()) {
    if (scheme.rules.repeatPolicy === 'best-only') {
      const best = [...group].sort((a, b) => {
        const pointsDiff = (b.calc.gradePoints ?? -1) - (a.calc.gradePoints ?? -1);
        if (pointsDiff !== 0) return pointsDiff;
        return b.termIndex - a.termIndex || b.order - a.order;
      })[0];
      if (best) selected.push(best);
    } else {
      // latest-only
      const latest = [...group].sort(
        (a, b) => b.termIndex - a.termIndex || b.order - a.order,
      )[0];
      if (latest) selected.push(latest);
    }
  }
  return selected;
}

/**
 * Credit-weighted CGPA across terms. Entries must be in chronological term
 * order (see academicSelectors.sortTerms). Repeat handling is per scheme.
 */
export function computeCGPA(
  entries: readonly TermSubjectsEntry[],
  scheme: GradingScheme,
): CgpaResult {
  const allSubjects = entries.flatMap((entry) => entry.subjects);
  const calculations = new Map<string, SubjectCalculation>();
  for (const subject of allSubjects) {
    calculations.set(subject.id, getSubjectCalculation(subject, scheme));
  }

  let order = 0;
  const completeCandidates: CandidateResult[] = [];
  entries.forEach((entry, termIndex) => {
    for (const subject of entry.subjects) {
      order += 1;
      const calc = calculations.get(subject.id);
      if (calc?.complete && calc.errors.length === 0 && subject.credits > 0) {
        completeCandidates.push({ subject, calc, termIndex, order });
      }
    }
  });

  const afterRepeat = selectByRepeatPolicy(completeCandidates, scheme);

  const attempted = afterRepeat.filter(
    (c) => c.subject.status !== 'withdrawn' || scheme.rules.includeWithdrawn,
  );
  const included = attempted.filter((c) => {
    if (c.subject.status === 'withdrawn' && !scheme.rules.includeWithdrawn) return false;
    if (c.calc.pass === false && !scheme.rules.includeFailed) return false;
    return true;
  });

  const creditsIncluded = included.reduce((sum, c) => sum + c.subject.credits, 0);
  const creditsAttempted = attempted.reduce((sum, c) => sum + c.subject.credits, 0);
  const creditsEarned = attempted.reduce(
    (sum, c) => sum + (c.calc.pass ? c.subject.credits : 0),
    0,
  );

  let weightedPoints = 0;
  let obtainedSum = 0;
  let maxSum = 0;
  for (const candidate of included) {
    if (candidate.calc.gradePoints !== null) {
      weightedPoints += candidate.subject.credits * candidate.calc.gradePoints;
    }
    obtainedSum += candidate.calc.obtained ?? 0;
    maxSum += candidate.calc.max;
  }

  const cgpaRaw =
    scheme.kind === 'grade-points' && creditsIncluded > 0
      ? weightedPoints / creditsIncluded
      : null;
  const percentageRaw = maxSum > 0 ? (obtainedSum / maxSum) * 100 : null;
  const cgpa = cgpaRaw !== null ? roundTo(cgpaRaw, scheme.roundingDecimals, scheme.roundingMode) : null;

  return {
    cgpa,
    cgpaRaw,
    percentage:
      percentageRaw !== null
        ? roundTo(percentageRaw, scheme.roundingDecimals, scheme.roundingMode)
        : null,
    percentageRaw,
    convertedPercentage: convertCgpaToPercentage(cgpa, scheme),
    creditsIncluded,
    creditsAttempted,
    creditsEarned,
    includedSubjectIds: included.map((c) => c.subject.id),
  };
}

/** Cumulative CGPA after each term, in entry order (skips uncalculable prefixes). */
export function computeCgpaProgression(
  entries: readonly TermSubjectsEntry[],
  scheme: GradingScheme,
): { termId: string; label: string; value: number; raw: number }[] {
  const points: { termId: string; label: string; value: number; raw: number }[] = [];
  entries.forEach((entry, index) => {
    const result = computeCGPA(entries.slice(0, index + 1), scheme);
    const raw = result.cgpaRaw ?? result.percentageRaw;
    const value = result.cgpa ?? result.percentage;
    if (raw !== null && value !== null) {
      points.push({ termId: entry.term.id, label: entry.term.name, value, raw });
    }
  });
  return points;
}

export function convertCgpaToPercentage(
  cgpa: number | null,
  scheme: GradingScheme,
): number | null {
  if (cgpa === null || scheme.cgpaToPercentageMultiplier === null) return null;
  const converted = cgpa * scheme.cgpaToPercentageMultiplier + scheme.cgpaToPercentageOffset;
  return roundTo(Math.max(converted, 0), scheme.roundingDecimals, scheme.roundingMode);
}

export function buildTermResultSnapshot(
  term: AcademicTerm,
  calculation: TermCalculation,
  schemeId: string,
  calculatedAt: string,
): AcademicResult {
  return {
    termId: term.id,
    schemeId,
    sgpa: calculation.sgpa,
    sgpaRaw: calculation.sgpaRaw,
    percentage: calculation.percentage,
    creditsEarned: calculation.creditsEarned,
    creditsAttempted: calculation.creditsAttempted,
    creditsIncluded: calculation.creditsIncluded,
    calculatedAt,
  };
}
