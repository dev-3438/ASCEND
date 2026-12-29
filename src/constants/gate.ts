export interface GatePaperCatalogEntry {
  code: string;
  name: string;
  /** Starter subject catalogue — fully editable/customisable in-app. */
  subjects: readonly string[];
}

export const GATE_PAPER_CATALOG: readonly GatePaperCatalogEntry[] = [
  {
    code: 'CS',
    name: 'Computer Science & IT',
    subjects: [
      'Engineering Mathematics', 'Discrete Mathematics', 'Digital Logic',
      'Computer Organization and Architecture', 'Programming and Data Structures',
      'Algorithms', 'Theory of Computation', 'Compiler Design', 'Operating Systems',
      'Database Management Systems', 'Computer Networks', 'General Aptitude',
    ],
  },
  {
    code: 'DA',
    name: 'Data Science & AI',
    subjects: [
      'Mathematics for Data Science', 'Probability & Statistics', 'Linear Algebra',
      'Programming in Python', 'Data Structures & Algorithms', 'Machine Learning',
      'Artificial Intelligence', 'Database Management Systems', 'General Aptitude',
    ],
  },
  {
    code: 'EC',
    name: 'Electronics & Communication',
    subjects: [
      'Engineering Mathematics', 'Networks', 'Signals and Systems', 'Electronic Devices',
      'Analog Circuits', 'Digital Circuits', 'Control Systems', 'Communications',
      'Electromagnetics', 'General Aptitude',
    ],
  },
  {
    code: 'EE',
    name: 'Electrical Engineering',
    subjects: [
      'Engineering Mathematics', 'Electric Circuits', 'Electromagnetic Fields',
      'Signals and Systems', 'Electrical Machines', 'Power Systems', 'Control Systems',
      'Power Electronics', 'General Aptitude',
    ],
  },
  {
    code: 'ME',
    name: 'Mechanical Engineering',
    subjects: [
      'Engineering Mathematics', 'Thermodynamics', 'Fluid Mechanics', 'Heat Transfer',
      'Theory of Machines', 'Strength of Materials', 'Manufacturing', 'General Aptitude',
    ],
  },
  {
    code: 'CE',
    name: 'Civil Engineering',
    subjects: [
      'Engineering Mathematics', 'Structural Analysis', 'Geotechnical Engineering',
      'Transportation Engineering', 'Environmental Engineering', 'Surveying', 'General Aptitude',
    ],
  },
];

export const GATE_XP_REWARDS = {
  lectureCompleted: 15,
  dppSession: 20,
  pyqSession: 25,
  mockTest: 50,
  topicLearningStage: 10,
  revisionSession: 10,
} as const;

export function lectureCompletedActivityId(lectureId: string): string { return `gate:lecture-completed:${lectureId}`; }
export function dppActivityId(sessionId: string): string { return `gate:dpp:${sessionId}`; }
export function pyqActivityId(sessionId: string): string { return `gate:pyq:${sessionId}`; }
export function mockActivityId(mockId: string): string { return `gate:mock:${mockId}`; }
export function topicLearningActivityId(topicId: string): string { return `gate:topic-learning:${topicId}`; }
export function revisionActivityId(revisionId: string): string { return `gate:revision:${revisionId}`; }
