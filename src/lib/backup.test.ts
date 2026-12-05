import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ScoreView } from "@contracts/score";
import { EXAMPLE_SCORES } from "./examples";

type StoredScore = ScoreView & { blob?: Blob };
const records = new Map<number, StoredScore>();

vi.mock("./offline", () => ({
  getOfflineScores: async () => [...records.values()].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
  getOfflineBlob: async (id: number) => records.get(id)?.blob ?? null,
  mergeOfflineScores: async (items: { sourceId: number; score: ScoreView; blob?: Blob; existingId?: number }[]) => {
    const idMap = new Map<number, number>();
    let added = 0;
    let skipped = 0;
    let generated = -2000;
    for (const item of items) {
      if (item.existingId !== undefined) {
        idMap.set(item.sourceId, item.existingId);
        skipped += 1;
        continue;
      }
      while (records.has(generated)) generated -= 1;
      const id = !records.has(item.sourceId) ? item.sourceId : generated--;
      records.set(id, {
        ...item.score,
        id,
        createdAt: new Date(item.score.createdAt),
        fileKey: item.blob ? `offline://${id}` : null,
        fileSize: item.blob?.size ?? item.score.fileSize,
        blob: item.blob,
      });
      idMap.set(item.sourceId, id);
      added += 1;
    }
    return { idMap, added, skipped };
  },
}));

import { createPersonalBackup, readPersonalBackup, restorePersonalBackup } from "./backup";

class MemoryStorage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
  removeItem(key: string) { this.values.delete(key); }
  clear() { this.values.clear(); }
}

const storage = new MemoryStorage();
vi.stubGlobal("localStorage", storage);

function localScore(): StoredScore {
  const blob = new Blob(["%PDF-1.7\nclarinet backup test"], { type: "application/pdf" });
  return {
    ...EXAMPLE_SCORES[0],
    id: -1001,
    title: "韦伯单簧管小协奏曲（备份测试）",
    fileKey: "offline://-1001",
    fileName: "韦伯：降E大调单簧管小协奏曲.pdf",
    fileSize: blob.size,
    mimeType: "application/pdf",
    createdAt: new Date("2026-12-05T10:00:00Z"),
    blob,
  };
}

function seedPersonalData() {
  const score = localScore();
  records.set(score.id, score);
  storage.setItem("clarinet-practice-plans", JSON.stringify([{ scoreId: score.id, title: score.title, composer: score.composer, status: "learning", targetMinutes: 120, updatedAt: "2026-12-05T10:00:00Z" }]));
  storage.setItem("clarinet-practice-sessions", JSON.stringify([{ id: "session-1", scoreId: score.id, title: score.title, composer: score.composer, minutes: 35, tempo: 96, notes: "注意换气", practicedAt: "2026-12-05T11:00:00Z" }]));
  storage.setItem("clarinet-favorites", JSON.stringify([score.id, 622]));
  storage.setItem(`clarinet-reader-ink:score-${score.id}`, JSON.stringify({ 1: [{ id: "stroke-1", tool: "highlighter", color: "#f2df35", size: 12, points: [{ x: 10, y: 20, pressure: 0.5 }] }] }));
  storage.setItem("clarinet-archive-activated-v1", "1");
  storage.setItem("clarinet-archive-device-id", "device-must-not-change");
}

beforeEach(() => {
  records.clear();
  storage.clear();
});

describe("personal ZIP backup", () => {
  it("round-trips original scores, annotations, practice and favorites without activation data", async () => {
    seedPersonalData();
    const backup = await createPersonalBackup();
    expect(backup.fileName).toContain("个人信息备份");
    expect(backup.summary).toMatchObject({ scoreCount: 1, fileCount: 1, practiceSessionCount: 1, annotationCount: 1 });
    expect(backup.warnings).toHaveLength(0);

    records.clear();
    storage.removeItem("clarinet-practice-plans");
    storage.removeItem("clarinet-practice-sessions");
    storage.removeItem("clarinet-favorites");
    storage.removeItem("clarinet-reader-ink:score--1001");

    const prepared = await readPersonalBackup(backup.blob);
    const restored = await restorePersonalBackup(prepared);
    expect(restored).toMatchObject({ addedScores: 1, addedSessions: 1, addedAnnotations: 1, skippedScores: 0 });
    const score = records.get(-1001);
    expect(score?.fileName).toBe("韦伯：降E大调单簧管小协奏曲.pdf");
    expect(await score?.blob?.text()).toBe("%PDF-1.7\nclarinet backup test");
    expect(JSON.parse(storage.getItem("clarinet-practice-sessions")!)).toHaveLength(1);
    expect(JSON.parse(storage.getItem("clarinet-favorites")!)).toEqual([-1001, 622]);
    expect(JSON.parse(storage.getItem("clarinet-reader-ink:score--1001")!)["1"][0].id).toBe("stroke-1");
    expect(storage.getItem("clarinet-archive-activated-v1")).toBe("1");
    expect(storage.getItem("clarinet-archive-device-id")).toBe("device-must-not-change");

    const repeated = await restorePersonalBackup(await readPersonalBackup(backup.blob));
    expect(repeated.addedScores).toBe(0);
    expect(repeated.skippedScores).toBe(1);
    expect(records.size).toBe(1);
    expect(JSON.parse(storage.getItem("clarinet-practice-sessions")!)).toHaveLength(1);
  });

  it("remaps colliding score IDs in plans, sessions, favorites and annotations", async () => {
    seedPersonalData();
    const backup = await createPersonalBackup();
    records.clear();
    storage.clear();
    records.set(-1001, { ...localScore(), title: "另一首同 ID 曲谱", blob: undefined, fileKey: null, fileName: null, fileSize: null });

    const result = await restorePersonalBackup(await readPersonalBackup(backup.blob));
    expect(result.addedScores).toBe(1);
    const restoredId = result.plans[0].scoreId;
    expect(restoredId).not.toBe(-1001);
    expect(records.get(restoredId)?.title).toContain("备份测试");
    expect(result.sessions[0].scoreId).toBe(restoredId);
    expect(result.favorites.has(restoredId)).toBe(true);
    expect(storage.getItem(`clarinet-reader-ink:score-${restoredId}`)).toContain("stroke-1");
  });

  it("rejects a damaged ZIP without changing existing data", async () => {
    seedPersonalData();
    const before = records.size;
    await expect(readPersonalBackup(new Blob(["not a zip"]))).rejects.toThrow("无法打开");
    expect(records.size).toBe(before);
    expect(storage.getItem("clarinet-archive-device-id")).toBe("device-must-not-change");
  });
});
