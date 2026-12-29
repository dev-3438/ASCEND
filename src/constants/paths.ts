import type { PathId } from '../types/progression';

export interface PathMeta {
  id: PathId;
  title: string;
  subtitle: string;
  /** What the Phase 3 path module will host (placeholder copy on detail screen). */
  phase3Placeholder: string;
}

export const PATH_ORDER: readonly PathId[] = ['academics', 'dsa', 'gate', 'achievements'];

export const PATH_META: Record<PathId, PathMeta> = {
  academics: {
    id: 'academics',
    title: 'Academics',
    subtitle: 'Coursework, subjects & grades',
    phase3Placeholder: 'Subjects, marks and CGPA tracking arrive in Phase 3.',
  },
  dsa: {
    id: 'dsa',
    title: 'DSA',
    subtitle: 'Data structures & algorithms',
    phase3Placeholder: 'Problem logging and pattern tracking arrive in Phase 3.',
  },
  gate: {
    id: 'gate',
    title: 'GATE',
    subtitle: 'Graduate Aptitude Test prep',
    phase3Placeholder: 'Syllabus checklist and mock-test history arrive in Phase 3.',
  },
  achievements: {
    id: 'achievements',
    title: 'Achievements',
    subtitle: 'Milestones & unlocked rewards',
    phase3Placeholder: 'Achievement creation with evidence arrives in Phase 3.',
  },
};
