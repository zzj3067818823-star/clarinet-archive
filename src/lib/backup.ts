import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { z } from "zod";
import type { ScoreView } from "@contracts/score";
import type { StrokeMap } from "@/components/reader/types";
import { getOfflineBlob, getOfflineScores, mergeOfflineScores, type OfflineMergeItem } from "@/lib/offline";
import {
  PLANS_KEY,
  SESSIONS_KEY,
  readPracticePlans,
  readPracticeSessions,
  type PracticePlan,
  type PracticeSession,
} from "@/lib/practice";

const FORMAT = "clarinet-archive-backup";
const VERSION = 1;
const FAVORITES_KEY = "clarinet-favorites";
const INK_PREFIX = "clarinet-reader-ink:";
const MAX_JSON_BYTES = 64 * 1024 * 1024;

const dateString = z.string().refine((value) => !Number.isNaN(Date.parse(value)), "Invalid date");
const scoreSchema = z.object({
  id: z.number().int().negative(),
  title: z.string(),
  originalTitle: z.string().nullable(),
  composer: z.string(),
  catalogue: z.string().nullable(),
  period: z.string(),
  genre: z.string(),
  instrumentation: z.string(),
  clarinetType: z.string(),
  relation: z.string(),
  difficulty: z.string(),
  fileRole: z.string(),
  sourceName: z.string(),
  sourceUrl: z.string().nullable(),
  license: z.string(),
  notes: z.string().nullable(),
  fileKey: z.string().nullable(),
  fileName: z.string().nullable(),
  fileSize: z.number().nonnegative().nullable(),
  mimeType: z.string().nullable(),
  createdAt: dateString,
  filePath: z.string().optional(),
  fileSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});
const planSchema = z.object({
  scoreId: z.number().int(),
  title: z.string(),
  composer: z.string(),
  status: z.enum(["not_started", "learning", "polishing", "completed"]),
  targetMinutes: z.number().nonnegative(),
  updatedAt: dateString,
});
const sessionSchema = z.object({
  id: z.string().min(1),
  scoreId: z.number().int(),
  title: z.string(),
  composer: z.string(),
  minutes: z.number().positive(),
  tempo: z.number().nullable(),
  notes: z.string(),
  practicedAt: dateString,
});
const strokeSchema = z.object({
  id: z.string(),
  tool: z.enum(["ballpoint", "pencil", "fountain", "highlighter", "eraser"]),
  color: z.string(),
  size: z.number().positive(),
  points: z.array(z.object({ x: z.number().finite(), y: z.number().finite(), pressure: z.number().finite() })),
});
const strokeMapSchema = z.record(z.string(), z.array(strokeSchema));
const dataSchema = z.object({
  scores: z.array(scoreSchema),
  practicePlans: z.array(planSchema),
  practiceSessions: z.array(sessionSchema),
  favorites: z.array(z.number().int()),
  readerInk: z.record(z.string(), strokeMapSchema),
});
const manifestSchema = z.object({
  format: z.literal(FORMAT),
  version: z.literal(VERSION),
  createdAt: dateString,
  scoreCount: z.number().int().nonnegative(),
  fileCount: z.number().int().nonnegative(),
  practiceSessionCount: z.number().int().nonnegative(),
  annotationCount: z.number().int().nonnegative(),
});

type BackupScore = z.infer<typeof scoreSchema>;
type BackupData = z.infer<typeof dataSchema>;
type BackupManifest = z.infer<typeof manifestSchema>;

export type BackupSummary = {
  scoreCount: number;
  fileCount: number;
  practiceSessionCount: number;
  annotationCount: number;
  totalBytes: number;
};

export type PreparedPersonalBackup = {
  summary: BackupSummary;
  createdAt: string;
  data: BackupData;
  files: Record<string, Blob>;
};

function readFavorites() {
  try {
    const value = JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((id): id is number => typeof id === "number") : [];
  } catch { return []; }
}

function readReaderInk() {
  const result: Record<string, StrokeMap> = {};
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (!key?.startsWith(INK_PREFIX)) continue;
    try {
      const value = JSON.parse(localStorage.getItem(key) ?? "{}") as StrokeMap;
      if (value && typeof value === "object" && !Array.isArray(value)) result[key] = value;
    } catch { /* Ignore unrelated or damaged local values. */ }
  }
  return result;
}

export async function getPersonalBackupSummary(): Promise<BackupSummary> {
  const scores = await getOfflineScores();
  return {
    scoreCount: scores.length,
    fileCount: scores.filter((score) => score.fileKey).length,
    practiceSessionCount: readPracticeSessions().length,
    annotationCount: Object.keys(readReaderInk()).length,
    totalBytes: scores.reduce((sum, score) => sum + (score.fileSize ?? 0), 0),
  };
}

function safeExtension(fileName: string | null) {
  const raw = fileName?.split(".").pop()?.toLowerCase() ?? "bin";
  const extension = raw.replace(/[^a-z0-9]/g, "").slice(0, 12);
  return extension || "bin";
}

function bytesToArrayBuffer(bytes: Uint8Array) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function sha256(bytes: Uint8Array) {
  if (!globalThis.crypto?.subtle) throw new Error("当前浏览器无法校验备份文件，请使用新版浏览器并通过 HTTPS 打开网站。");
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytesToArrayBuffer(bytes));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function localDateStamp() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export async function createPersonalBackup() {
  const scores = await getOfflineScores();
  const entries: Record<string, Uint8Array> = {};
  const backupScores: BackupScore[] = [];
  const warnings: string[] = [];
  let missingFiles = 0;

  for (const score of scores) {
    const blob = score.fileKey ? await getOfflineBlob(score.id) : null;
    let filePath: string | undefined;
    let fileSha256: string | undefined;
    if (score.fileKey && !blob) missingFiles += 1;
    if (blob) {
      filePath = `files/score-${score.id}.${safeExtension(score.fileName)}`;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      entries[filePath] = bytes;
      fileSha256 = await sha256(bytes);
    }
    const { createdAt, ...metadata } = score;
    backupScores.push({
      ...metadata,
      createdAt: createdAt.toISOString(),
      ...(filePath ? { filePath, fileSha256 } : {}),
    });
  }

  if (missingFiles) warnings.push(`${missingFiles} 个曲谱原文件已在浏览器中缺失，本次只保留了对应条目。`);
  const data: BackupData = {
    scores: backupScores,
    practicePlans: readPracticePlans(),
    practiceSessions: readPracticeSessions(),
    favorites: readFavorites(),
    readerInk: readReaderInk(),
  };
  const manifest: BackupManifest = {
    format: FORMAT,
    version: VERSION,
    createdAt: new Date().toISOString(),
    scoreCount: data.scores.length,
    fileCount: backupScores.filter((score) => score.filePath).length,
    practiceSessionCount: data.practiceSessions.length,
    annotationCount: Object.keys(data.readerInk).length,
  };
  entries["manifest.json"] = strToU8(JSON.stringify(manifest, null, 2));
  entries["data.json"] = strToU8(JSON.stringify(data));
  const zipped = zipSync(entries, { level: 6 });
  const fileName = `单簧管曲谱库-个人信息备份-${localDateStamp()}.zip`;
  return {
    blob: new Blob([bytesToArrayBuffer(zipped)], { type: "application/zip" }),
    fileName,
    summary: {
      scoreCount: manifest.scoreCount,
      fileCount: manifest.fileCount,
      practiceSessionCount: manifest.practiceSessionCount,
      annotationCount: manifest.annotationCount,
      totalBytes: backupScores.reduce((sum, score) => sum + (score.fileSize ?? 0), 0),
    } satisfies BackupSummary,
    warnings,
  };
}

function parseJson(bytes: Uint8Array, label: string) {
  if (!bytes || bytes.byteLength > MAX_JSON_BYTES) throw new Error(`${label} 缺失或过大，无法恢复。`);
  try { return JSON.parse(strFromU8(bytes)) as unknown; }
  catch { throw new Error(`${label} 已损坏，无法恢复。`); }
}

function assertSafeEntries(entries: Record<string, Uint8Array>) {
  for (const path of Object.keys(entries)) {
    if (path.startsWith("/") || path.includes("\\") || path.split("/").includes("..")) {
      throw new Error("备份中包含不安全的文件路径，已停止恢复。");
    }
  }
}

export async function readPersonalBackup(file: Blob): Promise<PreparedPersonalBackup> {
  let entries: Record<string, Uint8Array>;
  try { entries = unzipSync(new Uint8Array(await file.arrayBuffer())); }
  catch { throw new Error("无法打开这个压缩包，请选择由本网站生成的 ZIP 备份。"); }
  assertSafeEntries(entries);
  const manifestResult = manifestSchema.safeParse(parseJson(entries["manifest.json"], "备份清单"));
  const dataResult = dataSchema.safeParse(parseJson(entries["data.json"], "个人信息数据"));
  if (!manifestResult.success || !dataResult.success) {
    throw new Error("备份格式不正确或版本不受支持，现有数据没有被修改。");
  }
  const manifest = manifestResult.data;
  const data = dataResult.data;
  if (manifest.scoreCount !== data.scores.length || manifest.practiceSessionCount !== data.practiceSessions.length) {
    throw new Error("备份清单与内容不一致，文件可能不完整。");
  }
  const files: Record<string, Blob> = {};
  for (const score of data.scores) {
    if (!score.filePath) continue;
    if (!score.filePath.startsWith("files/") || !score.fileSha256) throw new Error("曲谱文件清单不完整，已停止恢复。");
    const bytes = entries[score.filePath];
    if (!bytes) throw new Error(`备份中缺少曲谱文件：${score.fileName ?? score.title}`);
    if (await sha256(bytes) !== score.fileSha256) throw new Error(`曲谱文件校验失败：${score.fileName ?? score.title}`);
    files[score.filePath] = new Blob([bytesToArrayBuffer(bytes)], { type: score.mimeType || "application/octet-stream" });
  }
  const actualFileCount = data.scores.filter((score) => score.filePath).length;
  if (manifest.fileCount !== actualFileCount || manifest.annotationCount !== Object.keys(data.readerInk).length) {
    throw new Error("备份文件数量校验失败，现有数据没有被修改。");
  }
  return {
    createdAt: manifest.createdAt,
    data,
    files,
    summary: {
      scoreCount: manifest.scoreCount,
      fileCount: manifest.fileCount,
      practiceSessionCount: manifest.practiceSessionCount,
      annotationCount: manifest.annotationCount,
      totalBytes: data.scores.reduce((sum, score) => sum + (score.fileSize ?? 0), 0),
    },
  };
}

function toScore(score: BackupScore): ScoreView {
  const { createdAt, filePath: _filePath, fileSha256: _fileSha256, ...metadata } = score;
  return { ...metadata, createdAt: new Date(createdAt) };
}

function sameScore(left: ScoreView, right: ScoreView) {
  if (left.title !== right.title || left.composer !== right.composer) return false;
  if (left.fileName && right.fileName) {
    return left.fileName === right.fileName && left.fileSize === right.fileSize;
  }
  return (left.sourceUrl ?? "") === (right.sourceUrl ?? "") && !left.fileKey && !right.fileKey;
}

function mergeStrokeMaps(current: StrokeMap, incoming: StrokeMap) {
  const result: StrokeMap = { ...current };
  for (const [page, importedStrokes] of Object.entries(incoming)) {
    const existingStrokes = result[Number(page)] ?? [];
    const ids = new Set(existingStrokes.map((stroke) => stroke.id));
    const additions = importedStrokes.filter((stroke) => !ids.has(stroke.id));
    result[Number(page)] = [...existingStrokes, ...additions];
  }
  return result;
}

function writeLocalStorageAtomically(updates: Record<string, string>) {
  const previous = new Map<string, string | null>();
  for (const key of Object.keys(updates)) previous.set(key, localStorage.getItem(key));
  try {
    for (const [key, value] of Object.entries(updates)) localStorage.setItem(key, value);
  } catch (reason) {
    for (const [key, value] of previous) {
      try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      } catch { /* Best-effort rollback; IndexedDB records are never deleted. */ }
    }
    throw reason;
  }
}

export async function restorePersonalBackup(prepared: PreparedPersonalBackup) {
  const currentScores = await getOfflineScores();
  const items: OfflineMergeItem[] = prepared.data.scores.map((backupScore) => {
    const score = toScore(backupScore);
    const blob = backupScore.filePath ? prepared.files[backupScore.filePath] : undefined;
    if (score.fileKey && !blob) {
      score.fileKey = null;
      score.fileSize = null;
      score.mimeType = null;
    }
    const duplicate = currentScores.find((current) => sameScore(current, score));
    return { sourceId: score.id, score, blob, existingId: duplicate?.id };
  });
  const merged = await mergeOfflineScores(items);
  const mapId = (id: number) => merged.idMap.get(id) ?? id;

  const currentPlans = readPracticePlans();
  const planMap = new Map<number, PracticePlan>(currentPlans.map((plan) => [plan.scoreId, plan]));
  for (const imported of prepared.data.practicePlans) {
    const plan = { ...imported, scoreId: mapId(imported.scoreId) };
    const existing = planMap.get(plan.scoreId);
    if (!existing || Date.parse(plan.updatedAt) > Date.parse(existing.updatedAt)) planMap.set(plan.scoreId, plan);
  }
  const plans = [...planMap.values()];

  const sessionMap = new Map<string, PracticeSession>(readPracticeSessions().map((session) => [session.id, session]));
  const beforeSessions = sessionMap.size;
  for (const imported of prepared.data.practiceSessions) {
    if (!sessionMap.has(imported.id)) sessionMap.set(imported.id, { ...imported, scoreId: mapId(imported.scoreId) });
  }
  const sessions = [...sessionMap.values()].sort((a, b) => Date.parse(b.practicedAt) - Date.parse(a.practicedAt));

  const favorites = new Set(readFavorites());
  for (const id of prepared.data.favorites) favorites.add(mapId(id));

  const currentInk = readReaderInk();
  const readerInk = { ...currentInk };
  let addedAnnotations = 0;
  for (const [key, strokes] of Object.entries(prepared.data.readerInk)) {
    const match = /^clarinet-reader-ink:score-(-?\d+)$/.exec(key);
    const restoredKey = match ? `${INK_PREFIX}score-${mapId(Number(match[1]))}` : key;
    if (!readerInk[restoredKey]) addedAnnotations += 1;
    readerInk[restoredKey] = mergeStrokeMaps(readerInk[restoredKey] ?? {}, strokes as StrokeMap);
  }

  const updates: Record<string, string> = {
    [PLANS_KEY]: JSON.stringify(plans),
    [SESSIONS_KEY]: JSON.stringify(sessions),
    [FAVORITES_KEY]: JSON.stringify([...favorites]),
  };
  for (const [key, strokes] of Object.entries(readerInk)) updates[key] = JSON.stringify(strokes);
  writeLocalStorageAtomically(updates);

  return {
    addedScores: merged.added,
    skippedScores: merged.skipped,
    addedSessions: sessions.length - beforeSessions,
    addedAnnotations,
    plans,
    sessions,
    favorites,
  };
}
