import { openDB } from "idb";
import type { ScoreView } from "@contracts/score";

const DB_NAME = "clarinet-archive-offline";
const STORE = "scores";
const REMOTE_CACHE = "clarinet-archive-catalogue-cache-v4";

type OfflineRecord = ScoreView & { blob?: Blob };
type OfflineMetadata = Omit<ScoreView, "id" | "createdAt" | "fileKey" | "fileName" | "fileSize" | "mimeType">;

export type OfflineMergeItem = {
  sourceId: number;
  score: ScoreView;
  blob?: Blob;
  existingId?: number;
};

function database() {
  return openDB<{ scores: { key: number; value: OfflineRecord } }>(DB_NAME, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    },
  });
}

let lastGeneratedId = 0;

export async function saveOfflineScore(metadata: OfflineMetadata, file?: File) {
  const db = await database();
  let id = Math.min(-Date.now(), lastGeneratedId - 1);
  while (await db.get(STORE, id)) id -= 1;
  lastGeneratedId = id;
  const record: OfflineRecord = {
    ...metadata,
    id,
    createdAt: new Date(),
    fileKey: file ? `offline://${id}` : null,
    fileName: file?.name ?? null,
    fileSize: file?.size ?? null,
    mimeType: file?.type || null,
    blob: file,
  };
  await db.put(STORE, record);
  return id;
}

export async function getOfflineScores() {
  const records = await (await database()).getAll(STORE);
  return records.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function getOfflineBlob(id: number) {
  const record = await (await database()).get(STORE, id);
  return record?.blob ?? null;
}

export async function deleteOfflineScore(id: number) {
  await (await database()).delete(STORE, id);
}

export async function mergeOfflineScores(items: OfflineMergeItem[]) {
  const db = await database();
  const transaction = db.transaction(STORE, "readwrite");
  const store = transaction.objectStore(STORE);
  const existing = await store.getAll();
  const usedIds = new Set(existing.map((record) => record.id));
  const idMap = new Map<number, number>();
  let added = 0;
  let skipped = 0;
  let nextId = Math.min(-Date.now(), lastGeneratedId - 1);

  function allocateId() {
    while (usedIds.has(nextId)) nextId -= 1;
    return nextId;
  }

  for (const item of items) {
    if (item.existingId !== undefined) {
      idMap.set(item.sourceId, item.existingId);
      skipped += 1;
      continue;
    }
    const id = item.sourceId < 0 && !usedIds.has(item.sourceId) ? item.sourceId : allocateId();
    usedIds.add(id);
    if (id <= nextId) nextId = id - 1;
    const record: OfflineRecord = {
      ...item.score,
      id,
      createdAt: new Date(item.score.createdAt),
      fileKey: item.blob ? `offline://${id}` : null,
      fileSize: item.blob ? item.blob.size : item.score.fileSize,
      blob: item.blob,
    };
    await store.put(record);
    idMap.set(item.sourceId, id);
    added += 1;
  }

  await transaction.done;
  lastGeneratedId = nextId;
  return { idMap, added, skipped };
}

export function cacheCatalogue(scores: ScoreView[]) {
  try { localStorage.setItem(REMOTE_CACHE, JSON.stringify(scores)); }
  catch { /* Storage quotas must not block normal catalogue use. */ }
}

export function readCachedCatalogue(): ScoreView[] {
  try {
    const rows = JSON.parse(localStorage.getItem(REMOTE_CACHE) ?? "[]") as ScoreView[];
    return rows.map((row) => ({ ...row, createdAt: new Date(row.createdAt) }));
  } catch { return []; }
}
