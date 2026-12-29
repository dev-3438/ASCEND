import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useAcademicsStore } from '@/stores/academicsStore';
import type { EducationLevel, ProgramStructure } from '@/types/academic';
import type { FieldErrors } from '@/services/academicValidation';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { FormField } from '@/features/academics/components/FormField';
import { OptionChips } from '@/features/academics/components/OptionChips';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { FieldLabel, MutedText, SuccessNote } from '@/features/shared/components/ModuleUI';

const LEVELS: readonly { value: EducationLevel; label: string }[] = [
  { value: 'school', label: 'School' },
  { value: 'diploma', label: 'Diploma' },
  { value: 'undergraduate', label: 'Undergraduate' },
  { value: 'postgraduate', label: 'Postgraduate' },
  { value: 'other', label: 'Other' },
];
const STRUCTURES: readonly { value: ProgramStructure; label: string }[] = [
  { value: 'semester', label: 'Semester' },
  { value: 'annual', label: 'Annual' },
  { value: 'custom', label: 'Custom' },
];

export default function EducationProfileScreen() {
  const { theme } = useTheme();
  const profile = useAcademicsStore((s) => s.profile);
  const schemes = useAcademicsStore((s) => s.schemes);
  const hasHydrated = useAcademicsStore((s) => s.hasHydrated);
  const saveProfile = useAcademicsStore((s) => s.saveProfile);

  const [educationLevel, setEducationLevel] = useState<EducationLevel>('undergraduate');
  const [institutionName, setInstitutionName] = useState('');
  const [universityOrBoard, setUniversityOrBoard] = useState('');
  const [courseName, setCourseName] = useState('');
  const [degreeType, setDegreeType] = useState('');
  const [branch, setBranch] = useState('');
  const [admissionYear, setAdmissionYear] = useState('');
  const [expectedGraduationYear, setExpectedGraduationYear] = useState('');
  const [currentAcademicYear, setCurrentAcademicYear] = useState('');
  const [currentTermLabel, setCurrentTermLabel] = useState('');
  const [gradingSchemeId, setGradingSchemeId] = useState('');
  const [programStructure, setProgramStructure] = useState<ProgramStructure>('semester');
  const [totalProgramTerms, setTotalProgramTerms] = useState('');
  const [requiredCreditsTotal, setRequiredCreditsTotal] = useState('');
  const [totalProgramDuration, setTotalProgramDuration] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saved, setSaved] = useState<string | null>(null);
  const initialised = useRef(false);

  useEffect(() => {
    if (!hasHydrated || initialised.current) return;
    initialised.current = true;
    if (profile) {
      setEducationLevel(profile.educationLevel);
      setInstitutionName(profile.institutionName);
      setUniversityOrBoard(profile.universityOrBoard);
      setCourseName(profile.courseName);
      setDegreeType(profile.degreeType);
      setBranch(profile.branch);
      setAdmissionYear(profile.admissionYear?.toString() ?? '');
      setExpectedGraduationYear(profile.expectedGraduationYear?.toString() ?? '');
      setCurrentAcademicYear(profile.currentAcademicYear);
      setCurrentTermLabel(profile.currentTermLabel);
      setGradingSchemeId(profile.gradingSchemeId);
      setProgramStructure(profile.programStructure);
      setTotalProgramTerms(profile.totalProgramTerms?.toString() ?? '');
      setRequiredCreditsTotal(profile.requiredCreditsTotal?.toString() ?? '');
      setTotalProgramDuration(profile.totalProgramDuration);
    } else if (schemes[0]) {
      setGradingSchemeId(schemes[0].id);
    }
  }, [hasHydrated, profile, schemes]);

  const onSave = () => {
    setSaved(null);
    const result = saveProfile({
      educationLevel, institutionName, universityOrBoard, courseName, degreeType, branch,
      admissionYear, expectedGraduationYear, currentAcademicYear, currentTermLabel,
      gradingSchemeId, programStructure, totalProgramTerms, requiredCreditsTotal, totalProgramDuration,
    });
    setErrors(result.errors);
    if (result.ok) {
      setSaved('Education profile saved. Completing it the first time earns the one-time profile XP; later edits never re-award it.');
    }
  };

  return (
    <AppScreen scroll>
      <AppHeader title="Education Profile" subtitle="Your real institution and program — customisable, never assumed" showBack />
      <SuccessNote text={saved} />
      <View style={styles.section}>
        <SectionHeader title="Level of education" />
        <OptionChips options={LEVELS} value={educationLevel} onChange={setEducationLevel} accessibilityLabel="Education level" />
        <FormField label="Institution name *" value={institutionName} onChangeText={setInstitutionName} error={errors.institutionName} placeholder="e.g. Delhi Technological University" />
        <FormField label="University / board" value={universityOrBoard} onChangeText={setUniversityOrBoard} placeholder="Affiliating university or board, if any" />
        <FormField label="Course / program *" value={courseName} onChangeText={setCourseName} error={errors.courseName} placeholder="e.g. Computer Science and Engineering" />
        <FormField label="Degree type *" value={degreeType} onChangeText={setDegreeType} error={errors.degreeType} hint="Free text — B.Tech, B.Sc, Class 12, custom diplomas, anything." placeholder="e.g. B.Tech (custom values welcome)" />
        <FormField label="Branch / specialisation" value={branch} onChangeText={setBranch} placeholder="Optional" />
      </View>

      <View style={styles.section}>
        <SectionHeader title="Program timeline" />
        <FormField label="Admission year" value={admissionYear} onChangeText={setAdmissionYear} error={errors.admissionYear} keyboardType="numeric" placeholder="2024" />
        <FormField label="Expected graduation year" value={expectedGraduationYear} onChangeText={setExpectedGraduationYear} error={errors.expectedGraduationYear} keyboardType="numeric" placeholder="2028" />
        <FormField label="Current academic year" value={currentAcademicYear} onChangeText={setCurrentAcademicYear} placeholder="e.g. 2026-27" />
        <FormField label="Current term label" value={currentTermLabel} onChangeText={setCurrentTermLabel} placeholder="e.g. Semester 5" />
        <FormField label="Total program duration" value={totalProgramDuration} onChangeText={setTotalProgramDuration} placeholder="e.g. 4 years" />
        <FormField label="Total terms in program" value={totalProgramTerms} onChangeText={setTotalProgramTerms} error={errors.totalProgramTerms} keyboardType="numeric" hint="Optional — used for “remaining terms” on the dashboard." placeholder="8" />
        <FormField label="Total required credits" value={requiredCreditsTotal} onChangeText={setRequiredCreditsTotal} error={errors.requiredCreditsTotal} keyboardType="decimal-pad" hint="Optional — used for credit completion progress." placeholder="160" />
      </View>

      <View style={styles.section}>
        <SectionHeader title="Structure & grading" />
        <FieldLabel>Program structure</FieldLabel>
        <OptionChips options={STRUCTURES} value={programStructure} onChange={setProgramStructure} accessibilityLabel="Program structure" />
        <FieldLabel>Grading scheme *</FieldLabel>
        {errors.gradingSchemeId ? <MutedText>{errors.gradingSchemeId}</MutedText> : null}
        <OptionChips
          options={schemes.map((s) => ({ value: s.id, label: s.name }))}
          value={gradingSchemeId}
          onChange={setGradingSchemeId}
          accessibilityLabel="Grading scheme"
        />
        <MutedText>Presets are examples only. Configure bands, rounding and rules in Grading Scheme Settings to match your institution.</MutedText>
      </View>

      <View style={styles.actions}>
        <PrimaryButton title={profile ? 'Save changes' : 'Save education profile'} onPress={onSave} accessibilityLabel="Save education profile" />
      </View>
      {profile ? (
        <View style={styles.actions}>
          <PrimaryButton title="Back to Academics dashboard" onPress={() => router.push('/academics')} />
        </View>
      ) : null}
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 24 },
  actions: { marginTop: 12 },
});
