export type GateTopicStatus = 'not-started' | 'learning' | 'practiced' | 'revised' | 'assessed';
export type GatePriority = 'high' | 'medium' | 'low';
export type LectureStatus = 'planned' | 'completed';
export type PyqDifficulty = 'easy' | 'medium' | 'hard' | 'mixed';
/** Configurable syllabus-completion rule. */
export type SyllabusRule = 'assessed-only' | 'staged-credit';

export interface GateProfile {
  id: string;
  playerId: string;
  examYear: number | null;
  /** Free text paper code/name (CS, EC, custom…) — never CS-only. */
  paper: string;
  preparationStartDate: string | null;
  targetScore: number | null;
  targetRank: number | null;
  dailyStudyGoalMinutes: number | null;
  weeklyStudyGoalMinutes: number | null;
  syllabusRule: SyllabusRule;
  createdAt: string;
  updatedAt: string;
}

export interface GateSubject {
  id: string;
  playerId: string;
  name: string;
  code: string;
  paper: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface GateTopic {
  id: string;
  playerId: string;
  subjectId: string;
  name: string;
  description: string;
  priority: GatePriority;
  status: GateTopicStatus;
  estimatedHours: number;
  actualHours: number;
  notes: string;
  completionDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GateLecture {
  id: string;
  playerId: string;
  subjectId: string;
  topicId: string | null;
  title: string;
  instructor: string;
  durationMinutes: number;
  date: string;
  status: LectureStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface GateDppSession {
  id: string;
  playerId: string;
  subjectId: string;
  topicId: string | null;
  date: string;
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface GatePyqSession {
  id: string;
  playerId: string;
  year: number;
  subjectId: string;
  topicId: string | null;
  date: string;
  attempted: number;
  correct: number;
  incorrect: number;
  difficulty: PyqDifficulty;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface GateMockTest {
  id: string;
  playerId: string;
  name: string;
  date: string;
  totalMarks: number;
  marksObtained: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  durationMinutes: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface GateRevision {
  id: string;
  playerId: string;
  topicId: string;
  revisionNumber: number;
  date: string;
  durationMinutes: number;
  confidence: number | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type GateHistoryEventType =
  | 'profile-saved' | 'subject-created' | 'subject-updated' | 'subject-deleted'
  | 'topic-created' | 'topic-updated' | 'topic-status' | 'topic-deleted'
  | 'lecture-created' | 'lecture-completed' | 'lecture-updated' | 'lecture-deleted'
  | 'dpp-created' | 'dpp-updated' | 'dpp-deleted' | 'pyq-created' | 'pyq-updated' | 'pyq-deleted'
  | 'mock-created' | 'mock-updated' | 'mock-deleted' | 'revision-created' | 'revision-deleted';

export interface GateHistoryEvent {
  id: string;
  playerId: string;
  type: GateHistoryEventType;
  title: string;
  description: string;
  entityType: 'profile' | 'subject' | 'topic' | 'lecture' | 'dpp' | 'pyq' | 'mock' | 'revision';
  entityId: string | null;
  createdAt: string;
}

/* Form inputs (strings from text fields) */
export interface GateProfileInput {
  examYear: string; paper: string; preparationStartDate: string; targetScore: string;
  targetRank: string; dailyStudyGoalMinutes: string; weeklyStudyGoalMinutes: string; syllabusRule: SyllabusRule;
}
export interface GateSubjectInput { name: string; code: string; paper: string; description: string }
export interface GateTopicInput {
  subjectId: string; name: string; description: string; priority: GatePriority; status: GateTopicStatus;
  estimatedHours: string; actualHours: string; notes: string; completionDate: string;
}
export interface GateLectureInput {
  subjectId: string; topicId: string; title: string; instructor: string; durationMinutes: string;
  date: string; status: LectureStatus; notes: string;
}
export interface GateDppInput {
  subjectId: string; topicId: string; date: string; attempted: string; correct: string;
  incorrect: string; unattempted: string; notes: string;
}
export interface GatePyqInput {
  year: string; subjectId: string; topicId: string; date: string; attempted: string;
  correct: string; incorrect: string; difficulty: PyqDifficulty; notes: string;
}
export interface GateMockInput {
  name: string; date: string; totalMarks: string; marksObtained: string; attempted: string;
  correct: string; incorrect: string; unattempted: string; durationMinutes: string; notes: string;
}
export interface GateRevisionInput {
  topicId: string; date: string; durationMinutes: string; confidence: string; notes: string;
}
