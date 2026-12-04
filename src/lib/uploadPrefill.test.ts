import { describe, expect, it } from "vitest";
import { EXAMPLE_SCORES } from "@/lib/examples";
import { createUploadForm, EMPTY_UPLOAD_FORM } from "@/lib/uploadPrefill";

 describe("createUploadForm", () => {
  it("creates an independent blank form without a score", () => {
    const form = createUploadForm();
    expect(form).toEqual(EMPTY_UPLOAD_FORM);
    expect(form).not.toBe(EMPTY_UPLOAD_FORM);
  });

  it("carries catalogue metadata into the downloaded-score upload", () => {
    const score = { ...EXAMPLE_SCORES[0], fileRole: "来源目录" };
    const form = createUploadForm(score);
    expect(form).toMatchObject({
      title: score.title,
      originalTitle: score.originalTitle,
      composer: score.composer,
      catalogue: score.catalogue,
      sourceName: score.sourceName,
      sourceUrl: score.sourceUrl,
      license: score.license,
      fileRole: "完整乐谱",
    });
  });
});
