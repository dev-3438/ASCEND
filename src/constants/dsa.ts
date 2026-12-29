export const DSA_PLATFORMS = [
  'LeetCode', 'Codeforces', 'CodeChef', 'GeeksforGeeks', 'HackerRank', 'AtCoder', 'InterviewBit', 'Other',
] as const;

export const DSA_TOPICS = [
  'Arrays', 'Strings', 'Linked Lists', 'Stacks', 'Queues', 'Trees', 'Binary Search Trees', 'Graphs',
  'Dynamic Programming', 'Greedy Algorithms', 'Recursion', 'Backtracking', 'Sorting', 'Searching',
  'Hashing', 'Heaps', 'Tries', 'Bit Manipulation', 'Sliding Window', 'Two Pointers', 'Mathematics', 'Other',
] as const;

export const DSA_XP_REWARDS = {
  easy: 10,
  medium: 20,
  hard: 40,
  practiceSession: 10,
  contestMilestone: 25,
  revision: 5,
} as const;

/** Configurable cap: revisiting one problem can earn the 5 XP revision reward at most this many times. */
export const MAX_REVISION_REWARDS_PER_PROBLEM = 3;

export function problemSolvedActivityId(problemId: string): string {
  return `dsa:problem-solved:${problemId}`;
}
export function problemRevisionActivityId(problemId: string, revisionNumber: number): string {
  return `dsa:problem-revisited:${problemId}:${revisionNumber}`;
}
export function contestActivityId(contestId: string): string {
  return `dsa:contest-milestone:${contestId}`;
}
export function sessionActivityId(sessionId: string): string {
  return `dsa:practice-session:${sessionId}`;
}
