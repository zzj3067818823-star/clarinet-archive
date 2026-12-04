import type { ScoreView } from "@contracts/score";

export const EMPTY_UPLOAD_FORM = {
  title: "",
  originalTitle: "",
  composer: "",
  catalogue: "",
  period: "古典",
  genre: "奏鸣曲",
  instrumentation: "单簧管与钢琴",
  clarinetType: "未特别注明",
  relation: "原作",
  difficulty: "未评定",
  fileRole: "完整乐谱",
  sourceName: "个人收录",
  sourceUrl: "",
  license: "",
  notes: "",
};

export type ScoreUploadForm = typeof EMPTY_UPLOAD_FORM;

export function createUploadForm(score?: ScoreView | null): ScoreUploadForm {
  if (!score) return { ...EMPTY_UPLOAD_FORM };
  return {
    title: score.title,
    originalTitle: score.originalTitle ?? "",
    composer: score.composer,
    catalogue: score.catalogue ?? "",
    period: score.period,
    genre: score.genre,
    instrumentation: score.instrumentation,
    clarinetType: score.clarinetType,
    relation: score.relation,
    difficulty: score.difficulty,
    fileRole: score.fileRole === "来源目录" ? "完整乐谱" : score.fileRole,
    sourceName: score.sourceName || "个人收录",
    sourceUrl: score.sourceUrl ?? "",
    license: score.license,
    notes: score.notes ?? "",
  };
}
