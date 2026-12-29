import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import { useAcademicsStore } from '@/stores/academicsStore';
import { formatDateTime } from '@/utils/dates';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { LoadingOrEmpty, MutedText } from '@/features/shared/components/ModuleUI';
import { CardTitle } from '@/features/shared/components/ModuleUI';

export default function AcademicHistoryScreen() {
  const { theme } = useTheme();
  const history = useAcademicsStore((s) => s.history);
  const hasHydrated = useAcademicsStore((s) => s.hasHydrated);
  return (
    <AppScreen scroll>
      <AppHeader title="Academic History" subtitle="Chronological record changes — independent from the XP ledger" showBack />
      {history.length === 0 ? (
        <LoadingOrEmpty hydrated={hasHydrated} icon="clock" title="No academic activity yet" message="Profile, term, subject, marks and scheme changes will appear here with timestamps. XP entries live separately in Activity History." />
      ) : (
        <>
          <SectionHeader title={`${history.length} events`} subtitle="Newest first" />
          <View style={styles.stack}>
            {history.map((e) => (
              <SystemCard key={e.id}>
                <CardTitle>{e.title}</CardTitle>
                <MutedText>{e.description}</MutedText>
                <MutedText>{`${e.type} · ${formatDateTime(e.createdAt)}`}</MutedText>
              </SystemCard>
            ))}
          </View>
        </>
      )}
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({ stack: { gap: 12 } });
