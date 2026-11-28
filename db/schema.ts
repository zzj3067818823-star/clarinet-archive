import {
  mysqlTable,
  serial,
  varchar,
  text,
  timestamp,
  int,
  index,
} from "drizzle-orm/mysql-core";

export const scores = mysqlTable(
  "scores",
  {
    id: serial("id").primaryKey(),
    title: varchar("title", { length: 255 }).notNull(),
    originalTitle: varchar("original_title", { length: 255 }),
    composer: varchar("composer", { length: 160 }).notNull(),
    catalogue: varchar("catalogue", { length: 80 }),
    period: varchar("period", { length: 40 }).notNull().default("未分期"),
    genre: varchar("genre", { length: 60 }).notNull().default("其他"),
    instrumentation: varchar("instrumentation", { length: 100 }).notNull(),
    clarinetType: varchar("clarinet_type", { length: 60 }).notNull().default("未特别注明"),
    relation: varchar("relation", { length: 40 }).notNull().default("原作"),
    difficulty: varchar("difficulty", { length: 40 }).notNull().default("未评定"),
    fileRole: varchar("file_role", { length: 40 }).notNull().default("完整乐谱"),
    sourceName: varchar("source_name", { length: 80 }).notNull().default("用户上传"),
    sourceUrl: text("source_url"),
    license: varchar("license", { length: 120 }).notNull().default("权利状态待确认"),
    notes: text("notes"),
    fileKey: text("file_key"),
    fileName: varchar("file_name", { length: 255 }),
    fileSize: int("file_size"),
    mimeType: varchar("mime_type", { length: 120 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("composer_idx").on(table.composer),
    index("instrumentation_idx").on(table.instrumentation),
    index("created_idx").on(table.createdAt),
  ],
);

export type Score = typeof scores.$inferSelect;
export type InsertScore = typeof scores.$inferInsert;
