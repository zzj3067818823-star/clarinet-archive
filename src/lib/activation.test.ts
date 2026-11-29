import { describe, expect, it } from "vitest";
import { hashActivationCode, normalizeActivationCode, verifyActivationCode } from "./activation";

const testCode = "TEST-CODE-ONLY-FOR-UNIT-TEST";

describe("activation codes", () => {
  it("normalizes case, spaces and separators", () => {
    expect(normalizeActivationCode(" abcd-efgh ijkl-mnop ")).toBe("ABCDEFGHIJKLMNOP");
  });

  it("accepts a code with the matching SHA-256 digest", async () => {
    const hash = await hashActivationCode(testCode);
    await expect(verifyActivationCode(testCode, [hash])).resolves.toBe(true);
    await expect(verifyActivationCode(testCode.toLowerCase(), [hash])).resolves.toBe(true);
  });

  it("rejects incorrect and short codes", async () => {
    const hash = await hashActivationCode(testCode);
    await expect(verifyActivationCode("WRONG-CODE-123456", [hash])).resolves.toBe(false);
    await expect(verifyActivationCode("1234", [hash])).resolves.toBe(false);
    await expect(verifyActivationCode(testCode, [])).resolves.toBe(false);
  });
});
