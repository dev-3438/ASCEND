import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { AcademicSubject } from '@/types/academic';
import type { SubjectCalculation } from '@/services/academicGradingService';
import { formatNumber } from '@/utils/progress';
import { SystemCard } from '@/components/ui/SystemCard';
import { AppIcon } from '@/components/system/AppIcon';
import { PATH_ICONS } from '@/components/cards/PathCard';

interface SubjectCardProps {
  subject: AcademicSubject;
  calculation: SubjectCalculation;
  onPress: () => void;
}

const TYPE_LABELS: Record<AcademicSubject['type'], string> = {
  theory: 'Theory',
  practical: 'Practical',
  lab: 'Lab',
  project: 'Project',
  elective: 'Elective',
  other: 'Other',
};

export function SubjectCard({ subject, calculation, onPress }: SubjectCardProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const complete = calculation.complete;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${subject.name}, ${complete ? `${calculation.percentage}%${calculation.grade ? `, grade ${calculation.grade}` : ''}` : 'marks incomplete'}`}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      <SystemCard style={styles.card} accent={theme.colors.primary}>
        <View style={styles.row}>
          <View style={[styles.iconWrap, { backgroundColor: theme.colors.primarySoft }]}>
            <AppIcon name={PATH_ICONS.academics} size={20} color={theme.colors.primary} />
          </View>
          <View style={styles.texts}>
            <Text style={styles.name} numberOfLines={1}>
              {subject.name}
            </Text>
            <Text style={styles.meta} numberOfLines={1}>
              {[subject.code || null, TYPE_LABELS[subject.type], `${formatNumber(subject.credits)} credits`]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            <Text style={styles.resultLine}>
              {complete && calculation.percentage !== null
                ? `${calculation.percentage}%${calculation.grade ? ` · ${calculation.grade}` : ''}${subject.marksFinalized ? ' · Final' : ' · Provisional'}`
                : 'Marks incomplete'}
            </Text>
          </View>
          {calculation.pass === false ? (
            <View style={styles.failPill}>
              <Text style={styles.failText}>FAIL</Text>
            </View>
          ) : null}
        </View>
      </SystemCard>
    </Pressable>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    card: { padding: theme.spacing.md },
    pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
    row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
    iconWrap: {
      width: 42,
      height: 42,
      borderRadius: theme.radius.xs,
      borderWidth: 1,
      borderColor: theme.colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    texts: { flex: 1 },
    name: { ...theme.typography.label, fontSize: 15, color: theme.colors.textPrimary },
    meta: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: 2 },
    resultLine: { ...theme.typography.caption, color: theme.colors.primary, marginTop: 3, fontWeight: '600' },
    failPill: {
      paddingHorizontal: theme.spacing.sm,
      paddingVertical: 3,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.dangerSoft,
      borderWidth: 1,
      borderColor: theme.colors.dangerSoft,
    },
    failText: { ...theme.typography.caption, color: theme.colors.danger, fontWeight: '800', fontSize: 10 },
  });
}
