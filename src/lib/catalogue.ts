import type { ScoreView } from "@contracts/score";

export type CatalogueFilters = {
  instrumentation: string;
  period: string;
  genre: string;
  relation: string;
  clarinetType: string;
};

export type ScoreSort = "default" | "title" | "composer" | "difficulty";

export function formatScoreTitle(score: Pick<ScoreView, "title" | "originalTitle">) {
  const original = score.originalTitle?.trim();
  if (!original) return score.title;
  if (score.title === original || !/\p{Script=Han}/u.test(score.title)) return original;
  return `${original}（${score.title}）`;
}

export function normalizeSearchText(value: string) {
  return value.normalize("NFKC").toLocaleLowerCase().replace(/[·・]/g, " ").trim();
}

function compactSearchText(value: string) {
  return normalizeSearchText(value).replace(/[\s.\-_/\\,()（）'’"]/g, "");
}

export function matchesCatalogue(score: ScoreView, query: string, filters: CatalogueFilters) {
  const terms = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  const fields = [
    score.title,
    score.originalTitle,
    score.composer,
    score.catalogue,
    score.period,
    score.genre,
    score.instrumentation,
    score.relation,
    score.clarinetType,
  ];
  const haystack = normalizeSearchText(fields.filter(Boolean).join(" "));
  const compactHaystack = compactSearchText(haystack);
  const textMatch = terms.every((term) => haystack.includes(term) || compactHaystack.includes(compactSearchText(term)));

  return textMatch && (Object.keys(filters) as (keyof CatalogueFilters)[])
    .every((key) => !filters[key] || score[key] === filters[key]);
}

export function sortScores(scores: ScoreView[], sort: ScoreSort) {
  if (sort === "default") return scores;
  const difficultyOrder = ["入门", "初级", "中级", "中高级", "高级", "专业级", "未评定"];
  return [...scores].sort((a, b) => {
    if (sort === "difficulty") {
      return difficultyOrder.indexOf(a.difficulty) - difficultyOrder.indexOf(b.difficulty)
        || a.title.localeCompare(b.title, "zh-CN");
    }
    return a[sort].localeCompare(b[sort], "zh-CN");
  });
}

function csvCell(value: string | number | null) {
  const text = value === null ? "" : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

export function scoresToCsv(scores: ScoreView[]) {
  const headers = ["作品中文名", "原文标题", "作曲家", "作品号", "演奏形式", "时期", "体裁", "单簧管类型", "原作关系", "难度", "来源", "来源链接", "版权与许可"];
  const rows = scores.map((score) => [
    score.title,
    score.originalTitle,
    score.composer,
    score.catalogue,
    score.instrumentation,
    score.period,
    score.genre,
    score.clarinetType,
    score.relation,
    score.difficulty,
    score.sourceName,
    score.sourceUrl,
    score.license,
  ]);
  return [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
}

export function downloadScoresCsv(scores: ScoreView[]) {
  const blob = new Blob(["\uFEFF", scoresToCsv(scores)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `单簧管曲谱库-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
