import type { ScoreView } from "@contracts/score";
import importedScores from "./imslp-data.json";

type ImportedScore = Omit<ScoreView,
  | "difficulty"
  | "fileRole"
  | "sourceName"
  | "license"
  | "notes"
  | "fileKey"
  | "fileName"
  | "fileSize"
  | "mimeType"
  | "createdAt"
>;

const createdAt = new Date("2026-01-01T00:00:00.000Z");

/**
 * Public catalogue metadata from IMSLP's MediaWiki API. No score files are
 * included. Chinese titles and composer names are editorial search aliases;
 * versions, files and rights must always be checked on the source page.
 */
export const IMSLP_SCORES: ScoreView[] = (importedScores as ImportedScore[]).map((score) => ({
  ...score,
  difficulty: "未评定",
  fileRole: "来源目录",
  sourceName: "IMSLP",
  license: "各版本及文件请查看原页面",
  notes: null,
  fileKey: null,
  fileName: null,
  fileSize: null,
  mimeType: null,
  createdAt,
}));
