import { describe, expect, it } from "vitest";
import { EXAMPLE_SCORES } from "./examples";
import { parseScoreFileName, recognizeScoreFile } from "./scoreRecognition";

describe("score metadata recognition", () => {
  it("reads Chinese composer, title and opus number from a file name", () => {
    const fields = parseScoreFileName("韦伯：降E大调单簧管小协奏曲 Op.26 精裝版 (分谱 钢伴)(1).pdf");
    expect(fields.composer).toBe("韦伯");
    expect(fields.title).toContain("降E大调单簧管小协奏曲");
    expect(fields.catalogue).toBe("Op.26");
  });

  it("matches the supplied Weber file name to the bilingual catalogue", async () => {
    const file = new File(["score"], "韦伯：降E大调单簧管小协奏曲 Op.26 精裝版 (分谱 钢伴)(1).mscz");
    const result = await recognizeScoreFile(file, EXAMPLE_SCORES);
    expect(result.fields.title).toBe("降 E 大调单簧管小协奏曲");
    expect(result.fields.originalTitle).toBe("Concertino in E-flat major, Op.26");
    expect(result.fields.composer).toContain("韦伯");
    expect(result.fields.catalogue).toBe("Op.26");
  });

  it("keeps an unrecognized English title separate from the required Chinese title", () => {
    const fields = parseScoreFileName("An Unknown Clarinet Piece.pdf");
    expect(fields.originalTitle).toBe("An Unknown Clarinet Piece");
    expect(fields.title).toBeUndefined();
  });
});
