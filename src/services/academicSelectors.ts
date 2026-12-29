import type {
  AcademicSubject,
  AcademicTerm,
  EducationProfile,
  GradingScheme,
  SubjectStatus,
} from '../types/academic';
import {
  computeCGPA,
  computeTermCalculation,
  getSubjectCalculation,
  type CgpaResult,
  type TermCalculation,
  type TermSubjectsEntry,
} from './academicGradingService';

export interface AcademicsSnapshotLike {
  profile: EducationProfile | null;
  terms: AcademicTerm[];
  subjects: AcademicSubject[];
  schemes: GradingScheme[];
  activeSchemeId: string | null;
}

export function getActiveScheme(state: AcademicsSnapshotLike): GradingScheme | null {
  const preferredId = state.profile?.gradingSchemeId ?? state.activeSchemeId;
  return (
    state.schemes.find((scheme) => scheme.id === preferredId) ??
    state.schemes.find((scheme) => scheme.id === state.activeSchemeId) ??
    state.schemes[0] ??
    null
  );
}

/** Chronological term order: termNumber, then start date, then creation. */
export function sortTerms(terms: readonly AcademicTerm[]): AcademicTerm[] {
  return [...terms].sort((a, b) => {
    const numberDiff = (a.termNumber ?? Number.MAX_SAFE_INTEGER) - (b.termNumber ?? Number.MAX_SAFE_INTEGER);
    if (numberDiff !== 0) return numberDiff;
    const dateDiff = (a.startDate ?? '9999').localeCompare(b.startDate ?? '9999');
    if (dateDiff !== 0) return dateDiff;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function subjectsForTerm(
  subjects: readonly AcademicSubject[],
  termId: string,
): AcademicSubject[] {
  return subjects.filter((subject) => subject.termId === termId);
}

export function buildTermEntries(state: AcademicsSnapshotLike): TermSubjectsEntry[] {
  return sortTerms(state.terms).map((term) => ({
    term,
    subjects: subjectsForTerm(state.subjects, term.id),
  }));
}

export function getCurrentTerm(state: AcademicsSnapshotLike): AcademicTerm | null {
  const ordered = sortTerms(state.terms);
  return ordered.find((term) => term.status === 'ongoing') ?? ordered[ordered.length - 1] ?? null;
}

/**
 * Effective term calculation: a completed term with a finalized snapshot
 * reports the snapshot values (its scheme may differ from the active one);
 * everything else is calculated live with the active scheme.
 */
export function getEffectiveTermCalculation(
  term: AcademicTerm,
  subjectsOfTerm: readonly AcademicSubject[],
  scheme: GradingScheme,
): TermCalculation {
  const live = computeTermCalculation(term, subjectsOfTerm, scheme);
  if (term.status === 'completed' && term.resultSnapshot) {
    const snapshot = term.resultSnapshot;
    return {
      ...live,
      sgpa: snapshot.sgpa,
      sgpaRaw: snapshot.sgpaRaw,
      percentage: snapshot.percentage,
      creditsEarned: snapshot.creditsEarned,
      creditsAttempted: snapshot.creditsAttempted,
      creditsIncluded: snapshot.creditsIncluded,
      resultStatus: 'final',
    };
  }
  return live;
}

export type PerformanceTrend = 'improving' | 'stable' | 'declining' | null;

export interface AcademicsSummary {
  scheme: GradingScheme | null;
  currentTerm: AcademicTerm | null;
  /** SGPA (grade-point schemes) or aggregate percentage (percentage schemes). */
  currentTermScore: number | null;
  currentTermScoreLabel: string;
  cgpa: CgpaResult | null;
  completedTerms: number;
  totalTerms: number;
  remainingTerms: number | null;
  creditsEarned: number;
  creditsAttempted: number;
  requiredCreditsTotal: number | null;
  creditsRemaining: number | null;
  subjectCounts: Record<SubjectStatus, number>;
  totalSubjects: number;
  averagePercentage: number | null;
  trend: PerformanceTrend;
  strongestSubject: { subject: AcademicSubject; percentage: number } | null;
  weakestSubject: { subject: AcademicSubject; percentage: number } | null;
}

function trendFromValues(values: readonly number[]): PerformanceTrend {
  if (values.length < 2) return null;
  const first = values[0];
  const last = values[values.length - 1];
  if (first === undefined || last === undefined) return null;
  const diff = last - first;
  if (diff > 0.25) return 'improving';
  if (diff < -0.25) return 'declining';
  return 'stable';
}

export function getAcademicsSummary(state: AcademicsSnapshotLike): AcademicsSummary {
  const scheme = getActiveScheme(state);
  const entries = buildTermEntries(state);
  const counts: Record<SubjectStatus, number> = {
    'not-started': 0,
    ongoing: 0,
    completed: 0,
    failed: 0,
    withdrawn: 0,
  };
  for (const subject of state.subjects) counts[subject.status] += 1;

  const emptyCgpa: CgpaResult | null = scheme
    ? computeCGPA(entries, scheme)
    : null;

  if (!scheme) {
    return {
      scheme: null,
      currentTerm: getCurrentTerm(state),
      currentTermScore: null,
      currentTermScoreLabel: 'Term score',
      cgpa: null,
      completedTerms: 0,
      totalTerms: entries.length,
      remainingTerms: null,
      creditsEarned: 0,
      creditsAttempted: 0,
      requiredCreditsTotal: state.profile?.requiredCreditsTotal ?? null,
      creditsRemaining: state.profile?.requiredCreditsTotal ?? null,
      subjectCounts: counts,
      totalSubjects: state.subjects.length,
      averagePercentage: null,
      trend: null,
      strongestSubject: null,
      weakestSubject: null,
    };
  }

  const currentTerm = getCurrentTerm(state);
  const currentCalc = currentTerm
    ? getEffectiveTermCalculation(currentTerm, subjectsForTerm(state.subjects, currentTerm.id), scheme)
    : null;
  const currentTermScore =
    currentCalc?.sgpa ?? currentCalc?.percentage ?? null;

  // Effective CGPA: finalized snapshots for completed terms, live for the rest.
  const hasSnapshots = entries.some((e) => e.term.status === 'completed' && e.term.resultSnapshot);
  let cgpa = emptyCgpa;
  if (hasSnapshots) {
    let weighted = 0;
    let includedCredits = 0;
    let attempted = 0;
    let earned = 0;
    for (const entry of entries) {
      if (entry.term.status === 'completed' && entry.term.resultSnapshot) {
        const snap = entry.term.resultSnapshot;
        if (snap.sgpaRaw !== null) weighted += snap.sgpaRaw * snap.creditsIncluded;
        includedCredits += snap.creditsIncluded;
        attempted += snap.creditsAttempted;
        earned += snap.creditsEarned;
      } else {
        const live = computeTermCalculation(entry.term, entry.subjects, scheme);
        if (live.sgpaRaw !== null) weighted += live.sgpaRaw * live.creditsIncluded;
        includedCredits += live.creditsIncluded;
        attempted += live.creditsAttempted;
        earned += live.creditsEarned;
      }
    }
    const raw = includedCredits > 0 && scheme.kind === 'grade-points' ? weighted / includedCredits : null;
    cgpa = {
      cgpa: raw !== null ? Number(raw.toFixed(scheme.roundingDecimals)) : null,
      cgpaRaw: raw,
      percentage: emptyCgpa?.percentage ?? null,
      percentageRaw: emptyCgpa?.percentageRaw ?? null,
      convertedPercentage: emptyCgpa?.convertedPercentage ?? null,
      creditsIncluded: includedCredits,
      creditsAttempted: attempted,
      creditsEarned: earned,
      includedSubjectIds: emptyCgpa?.includedSubjectIds ?? [],
    };
  }

  const effectiveCalcs = entries.map((entry) =>
    getEffectiveTermCalculation(entry.term, entry.subjects, scheme),
  );
  const creditsEarned = effectiveCalcs.reduce((sum, c) => sum + c.creditsEarned, 0);
  const creditsAttempted = effectiveCalcs.reduce((sum, c) => sum + c.creditsAttempted, 0);

  let strongest: AcademicsSummary['strongestSubject'] = null;
  let weakest: AcademicsSummary['weakestSubject'] = null;
  let percentageSum = 0;
  let percentageCount = 0;
  for (const subject of state.subjects) {
    const calc = getSubjectCalculation(subject, scheme);
    if (calc.percentage === null) continue;
    percentageSum += calc.percentage;
    percentageCount += 1;
    if (!strongest || calc.percentage > strongest.percentage) {
      strongest = { subject, percentage: calc.percentage };
    }
    if (!weakest || calc.percentage < weakest.percentage) {
      weakest = { subject, percentage: calc.percentage };
    }
  }

  const termScores = effectiveCalcs
    .map((c) => c.sgpa ?? c.percentage)
    .filter((value): value is number => value !== null);

  const totalProgramTerms = state.profile?.totalProgramTerms ?? null;
  const requiredCreditsTotal = state.profile?.requiredCreditsTotal ?? null;

  return {
    scheme,
    currentTerm,
    currentTermScore,
    currentTermScoreLabel: scheme.kind === 'grade-points' ? 'Current SGPA' : 'Current term %',
    cgpa,
    completedTerms: entries.filter((e) => e.term.status === 'completed').length,
    totalTerms: entries.length,
    remainingTerms:
      totalProgramTerms !== null ? Math.max(totalProgramTerms - entries.length, 0) : null,
    creditsEarned,
    creditsAttempted,
    requiredCreditsTotal,
    creditsRemaining:
      requiredCreditsTotal !== null ? Math.max(requiredCreditsTotal - creditsEarned, 0) : null,
    subjectCounts: counts,
    totalSubjects: state.subjects.length,
    averagePercentage: percentageCount > 0 ? percentageSum / percentageCount : null,
    trend: trendFromValues(termScores),
    strongestSubject: strongest,
    weakestSubject: weakest,
  };
}
