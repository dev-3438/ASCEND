import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { QuestForm } from '@/features/quests/components/QuestForm';
import { LoadingOrEmpty, MutedText } from '@/features/shared/components/ModuleUI';
import { useQuestsStore } from '@/stores/questsStore';
import { PERSONAL_QUEST_REWARDS } from '@/constants/gamification';

function paramId(raw: string | string[] | undefined): string | undefined {
  return (Array.isArray(raw) ? raw[0] : raw) || undefined;
}

export default function EditQuestScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(), []);
  const params = useLocalSearchParams<{ id?: string }>();
  const id = paramId(params.id);
  const quests = useQuestsStore((s) => s.quests);
  const hydrated = useQuestsStore((s) => s.hasHydrated);
  const editPersonalQuest = useQuestsStore((s) => s.editPersonalQuest);
  const quest = id ? quests.find((q) => q.id === id) : undefined;

  if (!quest || quest.category !== 'personal') {
    return (
      <AppScreen scroll>
        <AppHeader title="Edit Quest" subtitle="Personal quests only" showBack />
        <LoadingOrEmpty hydrated={hydrated} icon="target" title="Quest cannot be edited" message="Only your own active personal quests can be edited. System quests are fixed by the System.">
          <View style={styles.action}><PrimaryButton title="Back to quest board" onPress={() => router.replace('/(tabs)/quests')} /></View>
        </LoadingOrEmpty>
      </AppScreen>
    );
  }

  return (
    <AppScreen scroll>
      <AppHeader title="Edit Quest" subtitle="Objective changes reset progress" showBack />
      <SystemCard accent={theme.colors.primary}>
        <QuestForm
          initial={quest}
          submitLabel="Save changes"
          onSubmit={(values) => {
            const result = editPersonalQuest(quest.id, { ...values, xpReward: PERSONAL_QUEST_REWARDS[values.difficulty] });
            if (result.ok) router.replace(`/quests/${quest.id}`);
            return result;
          }}
          onCancel={() => router.back()}
        />
      </SystemCard>
      <View style={{ marginTop: theme.spacing.lg }}>
        <MutedText>Changing the objective clears counted progress — steps toward a different objective never silently carry over.</MutedText>
      </View>
    </AppScreen>
  );
}

function createStyles() {
  return StyleSheet.create({ action: { marginTop: 16, minWidth: 220 } });
}
