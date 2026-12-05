import type { ScoreView } from "@contracts/score";

export const PRACTICE_STATUS = {
  not_started: "未开始",
  learning: "识谱中",
  polishing: "打磨中",
  completed: "已完成",
} as const;

export type PracticeStatus = keyof typeof PRACTICE_STATUS;

export type PracticePlan = {
  scoreId: number;
  title: string;
  composer: string;
  status: PracticeStatus;
  targetMinutes: number;
  updatedAt: string;
};

export type PracticeSession = {
  id: string;
  scoreId: number;
  title: string;
  composer: string;
  minutes: number;
  tempo: number | null;
  notes: string;
  practicedAt: string;
};

export type PracticeSessionInput = {
  score: ScoreView;
  minutes: number;
  tempo: number | null;
  notes: string;
  practicedAt?: Date;
};

export const PLANS_KEY = "clarinet-practice-plans";
export const SESSIONS_KEY = "clarinet-practice-sessions";

function readList<T>(key: string): T[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeList<T>(key: string, value: T[]) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function readPracticePlans() {
  return readList<PracticePlan>(PLANS_KEY).filter((plan) =>
    typeof plan.scoreId === "number" && typeof plan.title === "string" && plan.targetMinutes >= 0,
  );
}

export function readPracticeSessions() {
  return readList<PracticeSession>(SESSIONS_KEY)
    .filter((session) => typeof session.id === "string" && session.minutes > 0 && !Number.isNaN(Date.parse(session.practicedAt)))
    .sort((a, b) => Date.parse(b.practicedAt) - Date.parse(a.practicedAt));
}

export function upsertPracticePlan(plans: PracticePlan[], plan: PracticePlan) {
  const exists = plans.some((item) => item.scoreId === plan.scoreId);
  return exists
    ? plans.map((item) => item.scoreId === plan.scoreId ? plan : item)
    : [plan, ...plans];
}

export function savePracticePlan(plan: PracticePlan) {
  const plans = upsertPracticePlan(readPracticePlans(), plan);
  writeList(PLANS_KEY, plans);
  return plans;
}

export function makePracticeSession(input: PracticeSessionInput): PracticeSession {
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    scoreId: input.score.id,
    title: input.score.title,
    composer: input.score.composer,
    minutes: Math.round(input.minutes),
    tempo: input.tempo,
    notes: input.notes.trim(),
    practicedAt: (input.practicedAt ?? new Date()).toISOString(),
  };
}

export function addPracticeSession(session: PracticeSession) {
  const sessions = [session, ...readPracticeSessions()]
    .sort((a, b) => Date.parse(b.practicedAt) - Date.parse(a.practicedAt));
  writeList(SESSIONS_KEY, sessions);
  return sessions;
}

export function deletePracticeSession(id: string) {
  const sessions = readPracticeSessions().filter((session) => session.id !== id);
  writeList(SESSIONS_KEY, sessions);
  return sessions;
}

function dayKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function startOfDay(date: Date) {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

export function startOfPracticeWeek(now: Date) {
  const result = startOfDay(now);
  result.setDate(result.getDate() - ((result.getDay() + 6) % 7));
  return result;
}

export function getPracticeStats(sessions: PracticeSession[], now = new Date()) {
  const weekStart = startOfPracticeWeek(now);
  const weekSessions = sessions.filter((session) => Date.parse(session.practicedAt) >= weekStart.getTime());
  const practiceDays = new Set(sessions.map((session) => dayKey(new Date(session.practicedAt))));
  const cursor = startOfDay(now);
  if (!practiceDays.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streakDays = 0;
  while (practiceDays.has(dayKey(cursor))) {
    streakDays += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return {
    weekMinutes: weekSessions.reduce((sum, session) => sum + session.minutes, 0),
    weekSessions: weekSessions.length,
    totalMinutes: sessions.reduce((sum, session) => sum + session.minutes, 0),
    streakDays,
  };
}

export function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} 分钟`;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return remaining ? `${hours} 小时 ${remaining} 分钟` : `${hours} 小时`;
}

export function formatPracticeDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).format(new Date(value));
}
