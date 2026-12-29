import { useMemo } from 'react';
import { useAcademicsStore } from '@/stores/academicsStore';
import { useDsaStore } from '@/stores/dsaStore';
import { useGateStore } from '@/stores/gateStore';
import { useAchievementsStore } from '@/stores/achievementsStore';
import { getRealPathStats, type DashboardModuleState } from '@/services/dashboardSelectors';
import type { DemoPathStat } from '@/services/playerSelectors';
import type { PathId } from '@/types/progression';

/** Subscribes to all four module stores and derives real headline metrics. */
export function useRealPathStats(): Record<PathId, DemoPathStat> {
  const academicsProfile = useAcademicsStore((s) => s.profile);
  const academicsTerms = useAcademicsStore((s) => s.terms);
  const academicsSubjects = useAcademicsStore((s) => s.subjects);
  const academicsSchemes = useAcademicsStore((s) => s.schemes);
  const academicsActiveSchemeId = useAcademicsStore((s) => s.activeSchemeId);
  const dsaProblems = useDsaStore((s) => s.problems);
  const dsaContests = useDsaStore((s) => s.contests);
  const dsaSessions = useDsaStore((s) => s.sessions);
  const gateProfile = useGateStore((s) => s.profile);
  const gateSubjects = useGateStore((s) => s.subjects);
  const gateTopics = useGateStore((s) => s.topics);
  const gateLectures = useGateStore((s) => s.lectures);
  const gateDpp = useGateStore((s) => s.dppSessions);
  const gatePyq = useGateStore((s) => s.pyqSessions);
  const gateMocks = useGateStore((s) => s.mocks);
  const gateRevisions = useGateStore((s) => s.revisions);
  const achievements = useAchievementsStore((s) => s.records);

  return useMemo<Record<PathId, DemoPathStat>>(() => {
    const state: DashboardModuleState = {
      academics: { profile: academicsProfile, terms: academicsTerms, subjects: academicsSubjects, schemes: academicsSchemes, activeSchemeId: academicsActiveSchemeId },
      dsaProblems, dsaContests, dsaSessions,
      gateProfile, gateSubjects, gateTopics, gateLectures, gateDpp, gatePyq, gateMocks, gateRevisions,
      achievements,
    };
    return getRealPathStats(state);
  }, [
    academicsProfile, academicsTerms, academicsSubjects, academicsSchemes, academicsActiveSchemeId,
    dsaProblems, dsaContests, dsaSessions,
    gateProfile, gateSubjects, gateTopics, gateLectures, gateDpp, gatePyq, gateMocks, gateRevisions,
    achievements,
  ]);
}
