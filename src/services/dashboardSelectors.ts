import type { PathId } from '@/types/progression';
import type { DemoPathStat } from '@/services/playerSelectors';
import { getAcademicsSummary, type AcademicsSnapshotLike } from '@/services/academicSelectors';
import { getDsaSummary } from '@/services/dsaService';
import { getGateSummary } from '@/services/gateService';
import { getAchievementsSummary } from '@/services/achievementsService';
import type { DsaContest, DsaPracticeSession, DsaProblem } from '@/types/dsa';
import type { GateDppSession, GateLecture, GateMockTest, GateProfile, GatePyqSession, GateRevision, GateSubject, GateTopic } from '@/types/gate';
import type { AchievementRecord } from '@/types/achievements';
import { toDateKey } from '@/utils/dates';

/** Route for each full Phase 3 module dashboard. */
export const MODULE_ROUTES: Record<PathId, string> = {
  academics: '/academics',
  dsa: '/dsa',
  gate: '/gate',
  achievements: '/achievements',
};

export interface DashboardModuleState {
  academics: AcademicsSnapshotLike;
  dsaProblems: readonly DsaProblem[];
  dsaContests: readonly DsaContest[];
  dsaSessions: readonly DsaPracticeSession[];
  gateProfile: GateProfile | null;
  gateSubjects: readonly GateSubject[];
  gateTopics: readonly GateTopic[];
  gateLectures: readonly GateLecture[];
  gateDpp: readonly GateDppSession[];
  gatePyq: readonly GatePyqSession[];
  gateMocks: readonly GateMockTest[];
  gateRevisions: readonly GateRevision[];
  achievements: readonly AchievementRecord[];
  todayKey?: string;
}

/**
 * Real-world headline metric per path, computed only from recorded module
 * data. Empty/zero states are honest zeros — never demo placeholders.
 */
export function getRealPathStats(state: DashboardModuleState): Record<PathId, DemoPathStat> {
  const academics = getAcademicsSummary(state.academics);
  const cgpaValue = academics.cgpa?.cgpa ?? academics.cgpa?.percentage ?? null;
  const dsa = getDsaSummary(state.dsaProblems, state.dsaContests, state.dsaSessions);
  const gate = getGateSummary({
    subjects: state.gateSubjects, topics: state.gateTopics, lectures: state.gateLectures,
    dpp: state.gateDpp, pyq: state.gatePyq, mocks: state.gateMocks, revisions: state.gateRevisions,
    rule: state.gateProfile?.syllabusRule ?? 'assessed-only', todayKey: state.todayKey ?? toDateKey(new Date()),
  });
  const achievements = getAchievementsSummary(state.achievements);

  return {
    academics: {
      statLabel: academics.scheme?.kind === 'grade-points' ? 'CGPA' : 'Cumulative %',
      statValue: cgpaValue !== null ? cgpaValue.toString() : academics.totalSubjects === 0 ? 'No records yet' : 'Not calculated yet',
    },
    dsa: {
      statLabel: 'Problems solved',
      statValue: `${dsa.solved} solved`,
    },
    gate: {
      statLabel: 'Syllabus completion',
      statValue: gate.totalTopics === 0 ? 'No syllabus yet' : `${Math.round(gate.syllabusPercent)}% complete`,
    },
    achievements: {
      statLabel: 'Achievements recorded',
      statValue: `${achievements.total} recorded`,
    },
  };
}
