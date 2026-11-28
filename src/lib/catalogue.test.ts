import { describe, expect, it } from "vitest";
import { EXAMPLE_SCORES } from "./examples";
import { formatScoreTitle, matchesCatalogue, scoresToCsv, sortScores } from "./catalogue";

const emptyFilters = { instrumentation: "", period: "", genre: "", relation: "", clarinetType: "" };

describe("catalogue search and sorting", () => {
  it("matches Chinese titles, original titles, bilingual composers and catalogue numbers", () => {
    expect(matchesCatalogue(EXAMPLE_SCORES[0], "K.622", emptyFilters)).toBe(true);
    expect(matchesCatalogue(EXAMPLE_SCORES[0], "K622", emptyFilters)).toBe(true);
    expect(matchesCatalogue(EXAMPLE_SCORES[0], "mozart", emptyFilters)).toBe(true);
    expect(matchesCatalogue(EXAMPLE_SCORES[0], "Clarinet Concerto", emptyFilters)).toBe(true);
    expect(matchesCatalogue(EXAMPLE_SCORES[0], "莫扎特", emptyFilters)).toBe(true);
    expect(matchesCatalogue(EXAMPLE_SCORES[0], "莫扎特 协奏曲", emptyFilters)).toBe(true);
  });

  it("combines search terms with filters", () => {
    const filters = { ...emptyFilters, period: "浪漫", instrumentation: "单簧管与钢琴" };
    expect(matchesCatalogue(EXAMPLE_SCORES[2], "勃拉姆斯", filters)).toBe(true);
    expect(matchesCatalogue(EXAMPLE_SCORES[1], "韦伯", filters)).toBe(false);
  });

  it("bundles a large, de-duplicated public source catalogue", () => {
    expect(EXAMPLE_SCORES.length).toBeGreaterThan(1400);
    expect(new Set(EXAMPLE_SCORES.map((score) => score.id)).size).toBe(EXAMPLE_SCORES.length);
    expect(new Set(EXAMPLE_SCORES.map((score) => score.sourceUrl)).size).toBe(EXAMPLE_SCORES.length);
    expect(EXAMPLE_SCORES.every((score) => score.sourceUrl?.startsWith("https://imslp.org/wiki/"))).toBe(true);
    expect(EXAMPLE_SCORES.every((score) => score.fileKey === null)).toBe(true);
    expect(EXAMPLE_SCORES.filter((score) => score.composer.includes("韦伯") && score.catalogue === "Op.73")).toHaveLength(1);
  });

  it("provides a Chinese alias and preserves the original name for every composer", () => {
    for (const score of EXAMPLE_SCORES) {
      const [chinese, original] = score.composer.split(" / ");
      expect(chinese).toMatch(/\p{Script=Han}/u);
      expect(original?.trim().length).toBeGreaterThan(0);
    }
    const bax = EXAMPLE_SCORES.find((score) => score.composer.endsWith("Arnold Bax"));
    expect(bax).toBeDefined();
    expect(matchesCatalogue(bax!, "巴克斯", emptyFilters)).toBe(true);
    expect(matchesCatalogue(bax!, "Arnold Bax", emptyFilters)).toBe(true);
  });

  it("provides a Chinese title and preserves the original title for every work", () => {
    for (const score of EXAMPLE_SCORES) {
      expect(score.title).toMatch(/\p{Script=Han}/u);
      expect(score.originalTitle?.trim().length).toBeGreaterThan(0);
      expect(formatScoreTitle(score)).toBe(`${score.originalTitle}（${score.title}）`);
    }
    const kaleidoscope = EXAMPLE_SCORES.find((score) => score.originalTitle === "Kaleidoscope");
    expect(kaleidoscope).toBeDefined();
    expect(matchesCatalogue(kaleidoscope!, "万花筒", emptyFilters)).toBe(true);
    expect(matchesCatalogue(kaleidoscope!, "Kaleidoscope", emptyFilters)).toBe(true);
  });

  it("does not mutate the source array while sorting", () => {
    const source = [...EXAMPLE_SCORES];
    const sorted = sortScores(source, "title");
    expect(sorted).not.toBe(source);
    expect(source[0].catalogue).toBe("K.622");
  });
});

describe("score title formatting", () => {
  it("puts a reliable Chinese title after the original title", () => {
    expect(formatScoreTitle(EXAMPLE_SCORES[0])).toBe("Clarinet Concerto in A major（A 大调单簧管协奏曲）");
  });

  it("does not repeat an original title without a Chinese translation", () => {
    expect(formatScoreTitle({ title: "Clarinet Concerto in A major", originalTitle: "Clarinet Concerto in A major" })).toBe("Clarinet Concerto in A major");
    expect(formatScoreTitle({ title: "12 Etudes", originalTitle: "12 Études" })).toBe("12 Études");
  });

  it("falls back to the Chinese title when the original title is empty", () => {
    expect(formatScoreTitle({ title: "A 大调单簧管协奏曲", originalTitle: null })).toBe("A 大调单簧管协奏曲");
  });
});

describe("CSV export", () => {
  it("uses a Chinese header and escapes commas, quotes and line breaks", () => {
    const score = { ...EXAMPLE_SCORES[0], title: "测试，\"曲谱\"", notes: "第一行\n第二行" };
    const csv = scoresToCsv([score]);
    expect(csv.startsWith('"作品中文名"')).toBe(true);
    expect(csv).toContain('"测试，""曲谱"""');
    expect(csv).toContain('"K.622"');
  });
});
