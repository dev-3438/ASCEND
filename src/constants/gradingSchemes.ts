import type { GradingScheme, SgpaRules } from '../types/academic';

export const DEFAULT_SGPA_RULES: SgpaRules = {
  includeFailed: true,
  includeWithdrawn: false,
  includeNonCredit: false,
  repeatPolicy: 'latest-only',
};

/**
 * Example/preset schemes only — an institution's real mapping must be
 * configured by the user in Grading Scheme Settings.
 */
export const PRESET_GRADING_SCHEMES: readonly GradingScheme[] = [
  {
    id: 'preset-grade-points-10',
    name: '10-Point Grade System (example)',
    description: 'O/A+/A/B+/B/C/F bands with grade points. Example only — match your institution.',
    kind: 'grade-points',
    bands: [
      { minPercentage: 90, maxPercentage: 100, label: 'O', gradePoints: 10, pass: true },
      { minPercentage: 80, maxPercentage: 89, label: 'A+', gradePoints: 9, pass: true },
      { minPercentage: 70, maxPercentage: 79, label: 'A', gradePoints: 8, pass: true },
      { minPercentage: 60, maxPercentage: 69, label: 'B+', gradePoints: 7, pass: true },
      { minPercentage: 50, maxPercentage: 59, label: 'B', gradePoints: 6, pass: true },
      { minPercentage: 40, maxPercentage: 49, label: 'C', gradePoints: 5, pass: true },
      { minPercentage: 0, maxPercentage: 39, label: 'F', gradePoints: 0, pass: false },
    ],
    roundingDecimals: 2,
    roundingMode: 'half-up',
    cgpaToPercentageMultiplier: 9.5,
    cgpaToPercentageOffset: 0,
    rules: { ...DEFAULT_SGPA_RULES },
    isPreset: true,
  },
  {
    id: 'preset-percentage-honours',
    name: 'Percentage Honours Bands (example)',
    description: 'Percentage-only reporting with honours classification bands.',
    kind: 'percentage',
    bands: [
      { minPercentage: 75, maxPercentage: 100, label: 'Distinction', gradePoints: null, pass: true },
      { minPercentage: 60, maxPercentage: 74, label: 'First Class', gradePoints: null, pass: true },
      { minPercentage: 50, maxPercentage: 59, label: 'Second Class', gradePoints: null, pass: true },
      { minPercentage: 40, maxPercentage: 49, label: 'Pass', gradePoints: null, pass: true },
      { minPercentage: 0, maxPercentage: 39, label: 'Fail', gradePoints: null, pass: false },
    ],
    roundingDecimals: 2,
    roundingMode: 'half-up',
    cgpaToPercentageMultiplier: null,
    cgpaToPercentageOffset: 0,
    rules: { ...DEFAULT_SGPA_RULES },
    isPreset: true,
  },
  {
    id: 'preset-board-bands',
    name: 'Board Grade Bands (example)',
    description: 'A1–E bands often used by school boards. Example only.',
    kind: 'percentage',
    bands: [
      { minPercentage: 91, maxPercentage: 100, label: 'A1', gradePoints: null, pass: true },
      { minPercentage: 81, maxPercentage: 90, label: 'A2', gradePoints: null, pass: true },
      { minPercentage: 71, maxPercentage: 80, label: 'B1', gradePoints: null, pass: true },
      { minPercentage: 61, maxPercentage: 70, label: 'B2', gradePoints: null, pass: true },
      { minPercentage: 51, maxPercentage: 60, label: 'C1', gradePoints: null, pass: true },
      { minPercentage: 41, maxPercentage: 50, label: 'C2', gradePoints: null, pass: true },
      { minPercentage: 33, maxPercentage: 40, label: 'D', gradePoints: null, pass: true },
      { minPercentage: 0, maxPercentage: 32, label: 'E', gradePoints: null, pass: false },
    ],
    roundingDecimals: 2,
    roundingMode: 'half-up',
    cgpaToPercentageMultiplier: null,
    cgpaToPercentageOffset: 0,
    rules: { ...DEFAULT_SGPA_RULES },
    isPreset: true,
  },
];

export const DEFAULT_GRADING_SCHEME_ID = PRESET_GRADING_SCHEMES[0].id;
