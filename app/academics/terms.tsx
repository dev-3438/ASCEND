import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useAcademicsStore } from '@/stores/academicsStore';
import { getActiveScheme, getEffectiveTermCalculation, sortTerms, subjectsForTerm } from '@/services/academicSelectors';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { TermCard } from '@/features/academics/components/TermCard';
import { LoadingOrEmpty } from '@/features/shared/components/ModuleUI';

export default function TermsScreen() {
  const { theme } = useTheme();
  const terms = useAcademicsStore((s) => s.terms);
  const subjects = useAcademicsStore((s) => s.subjects);
  const schemes = useAcademicsStore((s) => s.schemes);
  const activeSchemeId = useAcademicsStore((s) => s.activeSchemeId);
  const profile = useAcademicsStore((s) => s.profile);
  const hasHydrated = useAcademicsStore((s) => s.hasHydrated);

  const state = useMemo(() => ({ profile, terms, subjects, schemes, activeSchemeId }), [profile, terms, subjects, schemes, activeSchemeId]);
  const scheme = getActiveScheme(state);
  const ordered = useMemo(() => sortTerms(terms), [terms]);

  return (
    <AppScreen scroll>
      <AppHeader title="Semesters & Terms" subtitle="Semester, annual or custom terms — dates never auto-complete a term" showBack />
      {ordered.length === 0 ? (
        <LoadingOrEmpty hydrated={hasHydrated} icon="book" title="No academic records yet" message="Add your first semester to begin tracking your progress. You can add annual or custom terms too.">
          <View style={styles.action}>
            <PrimaryButton title="Add first term" onPress={() => router.push('/academics/term-edit')} />
          </View>
        </LoadingOrEmpty>
      ) : (
        <>
          <SectionHeader title={`${ordered.length} term${ordered.length === 1 ? '' : 's'}`} subtitle="Tap a term to view subjects and results" />
          <View style={styles.stack}>
            {ordered.map((term) => {
              const own = subjectsForTerm(subjects, term.id);
              const calc = scheme ? getEffectiveTermCalculation(term, own, scheme) : null;
              const score = calc ? (calc.sgpa !== null ? `SGPA ${calc.sgpa}` : calc.percentage !== null ? `${calc.percentage}%` : null) : null;
              return (
                <TermCard
                  key={term.id}
                  term={term}
                  subjectsCount={own.length}
                  scoreLabel={score}
                  creditsEarned={calc?.creditsEarned ?? 0}
                  onPress={() => router.push(`/academics/term?id=${term.id}`)}
                />
              );
            })}
          </View>
          <View style={styles.action}>
            <PrimaryButton title="Add term" onPress={() => router.push('/academics/term-edit')} />
          </View>
        </>
      )}
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  action: { marginTop: 20 },
});
