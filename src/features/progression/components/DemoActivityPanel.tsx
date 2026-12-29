import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ACTIVITY_CATALOG } from '@/constants/rewards';
import { PATH_META } from '@/constants/paths';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { ActivityTemplate } from '@/types/activity';
import { useProgressionStore } from '@/stores/progressionStore';
import { SystemCard } from '@/components/ui/SystemCard';
import { AppIcon } from '@/components/system/AppIcon';
import { PATH_ICONS } from '@/components/cards/PathCard';

/**
 * Controlled Phase 2 demo mechanism: each tap asserts a real-world activity
 * was completed and awards that template's configured XP through the engine
 * (once per generated activity instance — duplicates are rejected by the
 * ledger). Real validation arrives with Phase 3 modules + backend.
 */
export function DemoActivityPanel() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const awardActivity = useProgressionStore((s) => s.awardActivity);
  const paths = useProgressionStore((s) => s.player.paths);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleAward = (template: ActivityTemplate) => {
    setErrorMessage(null);
    const result = awardActivity({ activityTemplateId: template.id });
    if (!result.ok) {
      setErrorMessage(result.message);
    }
  };

  return (
    <SystemCard style={styles.card} accessibilityLabel="Log a demo activity">
      <Text style={styles.note}>
        Demo mode — tapping an activity asserts you completed it and awards its configured XP.
        Real validation arrives in Phase 3. XP is never awarded for merely viewing a screen.
      </Text>
      <View style={styles.list}>
        {ACTIVITY_CATALOG.map((template) => {
          const colors = theme.pathColors[template.path];
          const enabled = paths[template.path]?.enabled ?? false;
          return (
            <View key={template.id} style={[styles.row, !enabled && styles.rowDisabled]}>
              <View style={[styles.iconWrap, { backgroundColor: colors.soft }]}>
                <AppIcon name={PATH_ICONS[template.path]} size={18} color={colors.main} />
              </View>
              <View style={styles.texts}>
                <Text style={styles.title} numberOfLines={2}>
                  {template.title}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {PATH_META[template.path].title} · {template.category}
                </Text>
              </View>
              <Pressable
                onPress={() => handleAward(template)}
                disabled={!enabled}
                accessibilityRole="button"
                accessibilityState={{ disabled: !enabled }}
                accessibilityLabel={
                  enabled
                    ? `Log ${template.title}, earn ${template.baseXP} XP`
                    : `${template.title} unavailable because the ${PATH_META[template.path].title} path is disabled`
                }
                style={({ pressed }) => [
                  styles.awardBtn,
                  { backgroundColor: colors.soft, borderColor: `${colors.main}55` },
                  pressed && enabled && styles.pressed,
                  !enabled && styles.awardBtnDisabled,
                ]}
              >
                <Text style={[styles.awardText, { color: enabled ? colors.text : theme.colors.textMuted }]}>
                  {enabled ? `+${template.baseXP} XP` : 'Disabled'}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>
      {errorMessage ? (
        <Text style={styles.error} accessibilityRole="alert">
          {errorMessage}
        </Text>
      ) : null}
    </SystemCard>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    card: { padding: theme.spacing.lg },
    note: { ...theme.typography.bodySmall, color: theme.colors.textSecondary, marginBottom: theme.spacing.lg },
    list: { gap: theme.spacing.sm },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      paddingVertical: theme.spacing.sm,
    },
    rowDisabled: { opacity: 0.55 },
    iconWrap: {
      width: 38,
      height: 38,
      borderRadius: theme.radius.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    texts: { flex: 1 },
    title: { ...theme.typography.label, color: theme.colors.textPrimary, fontSize: 14 },
    meta: { ...theme.typography.caption, color: theme.colors.textMuted, marginTop: 1 },
    awardBtn: {
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.sm,
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      minWidth: 84,
      alignItems: 'center',
    },
    awardBtnDisabled: { borderColor: theme.colors.border },
    pressed: { opacity: 0.75, transform: [{ scale: 0.96 }] },
    awardText: { ...theme.typography.label, fontSize: 13 },
    error: { ...theme.typography.bodySmall, color: theme.colors.danger, marginTop: theme.spacing.md },
  });
}
