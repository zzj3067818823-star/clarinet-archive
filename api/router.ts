import { createRouter, publicQuery } from "./middleware";
import { scoresRouter } from "./scores";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  scores: scoresRouter,
});

export type AppRouter = typeof appRouter;
