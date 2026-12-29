import type {
  AssessmentComponent,
  AssessmentInput,
  EducationProfileInput,
  GradeBand,
  GradingScheme,
  SubjectInput,
  TermInput,
} from '../types/academic';

export type FieldErrors = Partial<Record<string, string>>;

export function parseOptionalNumber(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

export function isValidDateKey(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function validateOptionalYear(errors: FieldErrors, key: string, value: string, label: string): void {
  const trimmed = value.trim();
  if (trimmed === '') return;
  if (!/^\d{4}$/.test(trimmed)) {
    errors[key] = `${label} must be a 4-digit year.`;
    return;
  }
  const year = Number(trimmed);
  if (year < 1980 || year > 2100) errors[key] = `${label} looks out of range.`;
}

export function validateEducationProfileInput(input: EducationProfileInput): FieldErrors {
  const errors: FieldErrors = {};
  if (input.institutionName.trim() === '') errors.institutionName = 'Institution name is required.';
  if (input.courseName.trim() === '') errors.courseName = 'Course / program name is required.';
  if (input.degreeType.trim() === '') errors.degreeType = 'Degree type is required (use Custom if needed).';
  if (!input.gradingSchemeId) errors.gradingSchemeId = 'Choose a grading scheme.';
  validateOptionalYear(errors, 'admissionYear', input.admissionYear, 'Admission year');
  validateOptionalYear(errors, 'expectedGraduationYear', input.expectedGraduationYear, 'Expected graduation year');

  const admission = parseOptionalNumber(input.admissionYear);
  const graduation = parseOptionalNumber(input.expectedGraduationYear);
  if (admission !== null && graduation !== null && graduation < admission) {
    errors.expectedGraduationYear = 'Expected graduation year cannot be before admission year.';
  }

  const totalTerms = parseOptionalNumber(input.totalProgramTerms);
  if (input.totalProgramTerms.trim() !== '' && (totalTerms === null || totalTerms < 1 || !Number.isInteger(totalTerms))) {
    errors.totalProgramTerms = 'Total terms must be a positive whole number.';
  }
  const requiredCredits = parseOptionalNumber(input.requiredCreditsTotal);
  if (input.requiredCreditsTotal.trim() !== '' && (requiredCredits === null || requiredCredits < 0)) {
    errors.requiredCreditsTotal = 'Required credits cannot be negative.';
  }
  return errors;
}

export function validateTermInput(input: TermInput): FieldErrors {
  const errors: FieldErrors = {};
  if (input.name.trim() === '') errors.name = 'Term name is required (e.g. Semester 3).';
  const termNumber = parseOptionalNumber(input.termNumber);
  if (input.termNumber.trim() !== '' && (termNumber === null || termNumber < 1 || !Number.isInteger(termNumber))) {
    errors.termNumber = 'Term number must be a positive whole number.';
  }
  if (input.startDate.trim() !== '' && !isValidDateKey(input.startDate)) {
    errors.startDate = 'Use YYYY-MM-DD format.';
  }
  if (input.endDate.trim() !== '' && !isValidDateKey(input.endDate)) {
    errors.endDate = 'Use YYYY-MM-DD format.';
  }
  if (
    isValidDateKey(input.startDate) &&
    isValidDateKey(input.endDate) &&
    input.endDate < input.startDate
  ) {
    errors.endDate = 'End date cannot be before start date.';
  }
  return errors;
}

function validateMaxField(
  errors: FieldErrors,
  flag: boolean,
  maxText: string,
  key: string,
  label: string,
): void {
  if (!flag) return;
  const max = parseOptionalNumber(maxText);
  if (max === null || max <= 0) {
    errors[key] = `${label} maximum must be greater than 0.`;
  }
}

export function validateSubjectInput(input: SubjectInput): FieldErrors {
  const errors: FieldErrors = {};
  if (!input.termId) errors.termId = 'Choose a semester / term first.';
  if (input.name.trim() === '') errors.name = 'Subject name is required.';
  const credits = parseOptionalNumber(input.credits);
  if (input.credits.trim() === '' || credits === null || credits < 0) {
    errors.credits = 'Credits must be 0 or more (use 0 for a non-credit subject).';
  }
  validateMaxField(errors, input.includeInternal, input.internalMax, 'internalMax', 'Internal');
  validateMaxField(errors, input.includeExternal, input.externalMax, 'externalMax', 'External');
  validateMaxField(errors, input.includePractical, input.practicalMax, 'practicalMax', 'Practical');
  validateMaxField(errors, input.includeProject, input.projectMax, 'projectMax', 'Project');
  const anyComponent =
    input.includeInternal || input.includeExternal || input.includePractical || input.includeProject;
  if (!anyComponent) {
    errors.assessments = 'Enable at least one assessment component (internal, external, practical or project).';
  }
  return errors;
}

export function validateAssessmentInput(input: AssessmentInput): string[] {
  const errors: string[] = [];
  const label = input.name.trim() || 'Assessment';
  const max = parseOptionalNumber(input.maxMarks);
  if (max === null || max <= 0) {
    errors.push(`${label}: maximum marks must be greater than 0.`);
  }
  const obtainedText = input.obtainedMarks.trim();
  if (obtainedText !== '') {
    const obtained = Number(obtainedText);
    if (!Number.isFinite(obtained)) {
      errors.push(`${label}: obtained marks must be a number.`);
    } else if (obtained < 0) {
      errors.push(`${label}: obtained marks cannot be negative.`);
    } else if (max !== null && max > 0 && obtained > max) {
      errors.push(`${label}: obtained marks cannot exceed the maximum (${max}).`);
    }
  }
  const weightageText = input.weightage.trim();
  if (weightageText !== '') {
    const weightage = Number(weightageText);
    if (!Number.isFinite(weightage) || weightage < 0 || weightage > 100) {
      errors.push(`${label}: weightage must be between 0 and 100.`);
    }
  }
  if (input.date.trim() !== '' && !isValidDateKey(input.date)) {
    errors.push(`${label}: date must use YYYY-MM-DD format.`);
  }
  return errors;
}

export function validateAssessmentComponent(component: AssessmentComponent): string[] {
  const errors: string[] = [];
  const label = component.name || 'Assessment';
  if (!(component.maxMarks > 0)) errors.push(`${label}: maximum marks must be greater than 0.`);
  if (component.obtainedMarks !== null) {
    if (component.obtainedMarks < 0) errors.push(`${label}: obtained marks cannot be negative.`);
    else if (component.obtainedMarks > component.maxMarks) {
      errors.push(`${label}: obtained marks cannot exceed the maximum.`);
    }
  }
  if (component.weightage !== null && (component.weightage < 0 || component.weightage > 100)) {
    errors.push(`${label}: weightage must be between 0 and 100.`);
  }
  if (component.date !== null && !isValidDateKey(component.date)) {
    errors.push(`${label}: date must use YYYY-MM-DD format.`);
  }
  return errors;
}

export function validateGradeBands(bands: readonly GradeBand[]): string[] {
  const errors: string[] = [];
  if (bands.length === 0) return ['Add at least one grade band.'];
  const labels = new Set<string>();
  const mins = new Set<number>();
  for (const band of bands) {
    if (band.label.trim() === '') errors.push('Every band needs a grade label.');
    if (labels.has(band.label.trim().toLowerCase())) {
      errors.push(`Duplicate grade label “${band.label}”.`);
    }
    labels.add(band.label.trim().toLowerCase());
    if (mins.has(band.minPercentage)) errors.push(`Duplicate minimum percentage ${band.minPercentage}.`);
    mins.add(band.minPercentage);
    if (band.minPercentage < 0 || band.minPercentage > 100) {
      errors.push(`Band “${band.label}”: minimum must be between 0 and 100.`);
    }
    if (band.maxPercentage < band.minPercentage || band.maxPercentage > 100) {
      errors.push(`Band “${band.label}”: maximum must be ≥ minimum and ≤ 100.`);
    }
    if (band.gradePoints !== null && band.gradePoints < 0) {
      errors.push(`Band “${band.label}”: grade points cannot be negative.`);
    }
  }
  if (!bands.some((band) => band.minPercentage === 0)) {
    errors.push('One band must start at 0% so every percentage maps to a grade.');
  }
  return errors;
}

export function validateGradingScheme(scheme: GradingScheme): string[] {
  const errors: string[] = [];
  if (scheme.name.trim() === '') errors.push('Scheme name is required.');
  errors.push(...validateGradeBands(scheme.bands));
  if (scheme.roundingDecimals < 0 || scheme.roundingDecimals > 4 || !Number.isInteger(scheme.roundingDecimals)) {
    errors.push('Rounding decimal places must be a whole number between 0 and 4.');
  }
  if (
    scheme.cgpaToPercentageMultiplier !== null &&
    (!Number.isFinite(scheme.cgpaToPercentageMultiplier) || scheme.cgpaToPercentageMultiplier <= 0)
  ) {
    errors.push('CGPA conversion multiplier must be greater than 0 (or empty for none).');
  }
  return errors;
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.keys(errors).length > 0;
}
