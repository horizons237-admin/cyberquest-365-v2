export type Category =
  | 'WEB'
  | 'IA_LLM'
  | 'AGENTS'
  | 'CICD'
  | 'CLOUD'
  | 'CRYPTO_RESEAU'
  | 'AUTRES';

export type LabState = 'locked' | 'unlocked' | 'completed';

export type GradeId =
  | 'unranked'
  | 'novice'
  | 'initie'
  | 'apprenti'
  | 'analyste'
  | 'chasseur'
  | 'pentester'
  | 'hacker'
  | 'redteamer'
  | 'expert'
  | 'architecte'
  | 'maitre'
  | 'legende';

export interface User {
  id: string;
  email: string;
  pseudo: string;
  avatarUrl: string | null;
  certificateName?: string | null;
  emailReminders?: boolean;
  role: 'USER' | 'ADMIN';
}

export interface GradeInfo {
  id: GradeId;
  labelKey: string;
  minXp?: number;
  maxXp?: number | null;
}

export interface LabChallenge {
  /** Relative URL of the player's sandbox (signed, short-lived); null when logged out */
  sandboxUrl: string | null;
  hintsTotal: number;
  hintsUsed: number;
  hints: string[];
  hintPenalty: number;
  sameDayBonus: number;
  sameDayUntil: string;
  solution: string | null;
}

export interface Lab {
  id: string;
  dayOfYear: number;
  month: number;
  dayOfMonth: number;
  title: string;
  description?: string | null;
  theory?: string | null;
  category: Category;
  difficulty: number;
  xp: number;
  unlockAt: string;
  maxScore: number;
  /** false = the challenge for this day is not published yet */
  playable: boolean;
  state: LabState;
  score: number | null;
  xpEarned: number | null;
  submittedAt: string | null;
  hintsUsed: number | null;
  sameDay: boolean | null;
  challenge?: LabChallenge | null;
}

export interface LabSubmission {
  id: string;
  labId: string;
  score: number;
  xpEarned: number;
  hintsUsed: number;
  sameDay: boolean;
  submittedAt: string;
}

export interface MeStats {
  totalXp: number;
  labsCompleted: number;
  avgScore: number | null;
  grade: GradeInfo;
  xpToNextGrade: number | null;
  xpByCategory: Record<string, number>;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  pseudo: string;
  avatarUrl: string | null;
  xp: number;
  labsDone: number;
  grade: GradeInfo;
  variation: number | null;
  isCurrentUser: boolean;
}

export interface ApiError {
  code: string;
  messageKey: string;
  details?: unknown;
}

export interface FriendUser {
  friendshipId: string;
  id: string;
  pseudo: string;
  avatarUrl: string | null;
}

export interface Friend extends FriendUser {
  totalXp: number;
  labsCompleted: number;
}

export interface FriendsResponse {
  friends: Friend[];
  incoming: FriendUser[];
  outgoing: FriendUser[];
}

export interface GradeLevel {
  id: GradeId;
  month: number;
  minXp: number;
  maxXp: number | null;
  labelKey: string;
}

export interface SeasonInfo {
  start: string;
  resetAt: string;
  /** Before the season start: progress is test data and everyone is unranked */
  testPhase: boolean;
}

export interface TodayResponse {
  now: string;
  season: SeasonInfo;
  today: (Lab & { isToday: boolean }) | null;
  next: { id: string; dayOfYear: number; title: string; category: Category; unlockAt: string } | null;
}
