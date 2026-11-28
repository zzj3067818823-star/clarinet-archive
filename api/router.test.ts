import { describe, expect, it } from "vitest";
import { appRouter } from "./router";

describe("application API", () => {
  it("exposes a health response", async () => {
    const caller = appRouter.createCaller({} as never);
    const result = await caller.ping();
    expect(result.ok).toBe(true);
    expect(result.ts).toBeTypeOf("number");
  });
});
