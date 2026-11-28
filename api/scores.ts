import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, like, or } from "drizzle-orm";
import { createRouter, publicQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { scores } from "../db/schema";
import { storage } from "./lib/storage";

const filters = z.object({
  q: z.string().max(120).optional(),
  instrumentation: z.string().max(100).optional(),
  period: z.string().max(40).optional(),
  genre: z.string().max(60).optional(),
  relation: z.string().max(40).optional(),
  clarinetType: z.string().max(60).optional(),
});

const metadata = z.object({
  title: z.string().trim().min(1, "请填写作品名").max(255),
  originalTitle: z.string().trim().max(255).optional(),
  composer: z.string().trim().min(1, "请填写作曲家").max(160),
  catalogue: z.string().trim().max(80).optional(),
  period: z.string().min(1).max(40),
  genre: z.string().min(1).max(60),
  instrumentation: z.string().min(1).max(100),
  clarinetType: z.string().min(1).max(60),
  relation: z.string().min(1).max(40),
  difficulty: z.string().min(1).max(40),
  fileRole: z.string().min(1).max(40),
  sourceName: z.string().trim().min(1).max(80),
  sourceUrl: z.union([z.string().url(), z.literal("")]).optional(),
  license: z.string().trim().min(1, "请确认版权或许可状态").max(120),
  notes: z.string().trim().max(3000).optional(),
});

export const scoresRouter = createRouter({
  list: publicQuery.input(filters).query(async ({ input }) => {
    const conditions = [];
    if (input.q?.trim()) {
      const terms = input.q.trim().split(/\s+/).filter(Boolean);
      for (const value of terms) {
        const term = `%${value}%`;
        conditions.push(
          or(
            like(scores.title, term),
            like(scores.originalTitle, term),
            like(scores.composer, term),
            like(scores.catalogue, term),
            like(scores.period, term),
            like(scores.genre, term),
            like(scores.instrumentation, term),
            like(scores.relation, term),
            like(scores.clarinetType, term),
          ),
        );
      }
    }
    for (const key of ["instrumentation", "period", "genre", "relation", "clarinetType"] as const) {
      const value = input[key];
      if (value) conditions.push(eq(scores[key], value));
    }
    return getDb()
      .select()
      .from(scores)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(scores.createdAt), desc(scores.id))
      .limit(2000);
  }),

  byId: publicQuery.input(z.object({ id: z.number().int().positive() })).query(async ({ input }) => {
    const [score] = await getDb().select().from(scores).where(eq(scores.id, input.id)).limit(1);
    if (!score) throw new TRPCError({ code: "NOT_FOUND", message: "没有找到这部作品" });
    return score;
  }),

  stats: publicQuery.query(async () => {
    const rows = await getDb().select({ composer: scores.composer, instrumentation: scores.instrumentation }).from(scores);
    return {
      total: rows.length,
      composers: new Set(rows.map((row) => row.composer)).size,
      groups: new Set(rows.map((row) => row.instrumentation)).size,
    };
  }),

  upload: publicQuery
    .input(
      metadata.extend({
        fileName: z.string().min(1).max(255),
        mimeType: z.string().max(120),
        contentBase64: z.string().min(1).max(28_000_000),
      }),
    )
    .mutation(async ({ input }) => {
      const bytes = Buffer.from(input.contentBase64, "base64");
      if (bytes.length === 0 || bytes.length > 20 * 1024 * 1024) {
        throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "文件不能为空，且不能超过 20 MB" });
      }
      const saved = await storage.uploadFile({
        fileContent: new Uint8Array(bytes),
        fileName: `scores/${input.fileName}`,
        contentType: input.mimeType,
      });
      const { contentBase64, ...data } = input;
      void contentBase64;
      const [{ id }] = await getDb()
        .insert(scores)
        .values({ ...data, fileKey: saved.key, fileName: saved.fileName, fileSize: saved.size, mimeType: saved.contentType })
        .$returningId();
      return { id };
    }),

  addLink: publicQuery.input(metadata).mutation(async ({ input }) => {
    const [{ id }] = await getDb().insert(scores).values(input).$returningId();
    return { id };
  }),

  fileUrl: publicQuery.input(z.object({ id: z.number().int().positive(), download: z.boolean().default(false) })).mutation(async ({ input }) => {
    const [score] = await getDb().select().from(scores).where(eq(scores.id, input.id)).limit(1);
    if (!score?.fileKey) throw new TRPCError({ code: "NOT_FOUND", message: "这部作品没有已上传文件" });
    return storage.getPresignedUrl({ key: score.fileKey, download: input.download });
  }),
});
