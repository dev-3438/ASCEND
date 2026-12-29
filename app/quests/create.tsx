import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { QuestForm } from '@/features/quests/components/QuestForm';
import { MutedText } from '@/features/shared/components/ModuleUI';
import { useQuestsStore } from '@/stores/questsStore';
import { createPersonalQuest, type GamificationCore } from '@/services/gamificationService';
import { useGamificationStore } from '@/stores/gamificationStore';
import { useProgressionStore } from '@/stores/progressionStore';

export default function CreateQuestScreen() {
  const { theme } = useTheme();
  const quests = useQuestsStore((s) => s.quests);
  const setQuests = useQuestsStore((s) => s.setQuests);

  const handleSubmit: React.ComponentProps<typeof QuestForm>['onSubmit'] = (values) => {
    const g = useGamificationStore.getState();
    const core: GamificationCore = {
      quests,
      processedEventIds: g.processedEventIds,
      processedSourceKeys: g.processedSourceKeys,
      counters: g.counters,
      streak: g.streak,
      achievementUnlocks: g.achievementUnlocks,
      milestoneUnlocks: g.milestoneUnlocks,
    };
    const result = createPersonalQuest(core, useProgressionStore.getState().player.id, {
      ...values,
      objectiveFilter: null,
    }, new Date().toISOString());
    if ('error' in result) return { ok: false, error: result.error };
    setQuests([...quests, result.quest]);
    router.replace(`/quests/${result.quest.id}`);
    return { ok: true, error: null };
  };

  return (
    <AppScreen scroll>
      <AppHeader title="New Personal Quest" subtitle="Controlled rewards — no farming loops" showBack />
      <SystemCard accent={theme.colors.primary}>
        <QuestForm submitLabel="Create quest" onSubmit={handleSubmit} onCancel={() => router.back()} />
      </SystemCard>
      <View style={{ marginTop: theme.spacing.lg }}>
        <MutedText>Personal quests track real activities from your modules automatically. Self-validated objectives are logged by you, one honest step at a time.</MutedText>
      </View>
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
