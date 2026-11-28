import { describe, expect, it } from "vitest";
import { EXAMPLE_SCORES } from "./examples";
import {
  formatDuration,
  getPracticeStats,
  makePracticeSession,
  startOfPracticeWeek,
  upsertPracticePlan,
  type PracticeSession,
} from "./practice";

const score = EXAMPLE_SCORES[0];

function session(practicedAt: string, minutes = 30): PracticeSession {
  return makePracticeSession({ score, minutes, tempo: null, notes: "", practicedAt: new Date(practicedAt) });
}

describe("practice statistics", () => {
  it("starts the practice week on Monday in local time", () => {
    expect(startOfPracticeWeek(new Date("2026-11-28T12:00:00")).getDay()).toBe(1);
    expect(startOfPracticeWeek(new Date("2026-11-28T12:00:00")).getDate()).toBe(23);
  });

  it("counts this week's minutes and consecutive practice days", () => {
    const sessions = [
      session("2026-11-28T09:00:00", 25),
      session("2026-11-27T09:00:00", 35),
      session("2026-11-26T09:00:00", 20),
      session("2026-11-22T09:00:00", 90),
    ];
    const stats = getPracticeStats(sessions, new Date("2026-11-28T12:00:00"));
    expect(stats.weekMinutes).toBe(80);
    expect(stats.weekSessions).toBe(3);
    expect(stats.totalMinutes).toBe(170);
    expect(stats.streakDays).toBe(3);
  });

  it("keeps a streak through today when yesterday was the last practice", () => {
    const stats = getPracticeStats([
      session("2026-11-27T09:00:00"),
      session("2026-11-26T09:00:00"),
    ], new Date("2026-11-28T12:00:00"));
    expect(stats.streakDays).toBe(2);
  });
});

describe("practice plans and formatting", () => {
  it("updates an existing plan without creating a duplicate", () => {
    const plan = { scoreId: 1, title: score.title, composer: score.composer, status: "learning" as const, targetMinutes: 120, updatedAt: "2026-11-28" };
    const updated = upsertPracticePlan([plan], { ...plan, targetMinutes: 180 });
    expect(updated).toHaveLength(1);
    expect(updated[0].targetMinutes).toBe(180);
  });

  it("formats durations for quick scanning", () => {
    expect(formatDuration(45)).toBe("45 分钟");
    expect(formatDuration(60)).toBe("1 小时");
    expect(formatDuration(95)).toBe("1 小时 35 分钟");
  });
});
