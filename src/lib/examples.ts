import type { ScoreView } from "@contracts/score";
import { IMSLP_SCORES } from "./imslpCatalogue";

const createdAt = new Date("2026-01-01T00:00:00.000Z");

/**
 * Curated entries stay first; the larger public IMSLP catalogue follows.
 * Only source metadata is bundled, never third-party score files.
 */
const FEATURED_SCORES: ScoreView[] = [
  {
    id: 1,
    title: "A 大调单簧管协奏曲",
    originalTitle: "Clarinet Concerto in A major",
    composer: "沃尔夫冈·阿玛多伊斯·莫扎特 / Wolfgang Amadeus Mozart",
    catalogue: "K.622",
    period: "古典",
    genre: "协奏曲",
    instrumentation: "单簧管与管弦乐队",
    clarinetType: "A 调单簧管",
    relation: "原作",
    difficulty: "专业级",
    fileRole: "来源目录",
    sourceName: "IMSLP",
    sourceUrl: "https://imslp.org/wiki/Clarinet_Concerto_in_A_major%2C_K.622_(Mozart%2C_Wolfgang_Amadeus)",
    license: "各版本及文件请查看原页面",
    notes: "示例条目仅提供原站目录，不随项目分发乐谱文件。",
    fileKey: null,
    fileName: null,
    fileSize: null,
    mimeType: null,
    createdAt,
  },
  {
    id: 2,
    title: "F 小调第一单簧管协奏曲",
    originalTitle: "Clarinet Concerto No.1 in F minor",
    composer: "卡尔·马利亚·冯·韦伯 / Carl Maria von Weber",
    catalogue: "Op.73",
    period: "浪漫",
    genre: "协奏曲",
    instrumentation: "单簧管与管弦乐队",
    clarinetType: "降 B 调单簧管",
    relation: "原作",
    difficulty: "专业级",
    fileRole: "来源目录",
    sourceName: "IMSLP",
    sourceUrl: "https://imslp.org/wiki/Clarinet_Concerto_No.1%2C_Op.73_(Weber%2C_Carl_Maria_von)",
    license: "各版本及文件请查看原页面",
    notes: null,
    fileKey: null,
    fileName: null,
    fileSize: null,
    mimeType: null,
    createdAt,
  },
  {
    id: 3,
    title: "F 小调第一单簧管奏鸣曲",
    originalTitle: "Clarinet Sonata No.1 in F minor",
    composer: "约翰内斯·勃拉姆斯",
    catalogue: "Op.120 No.1",
    period: "浪漫",
    genre: "奏鸣曲",
    instrumentation: "单簧管与钢琴",
    clarinetType: "降 B 调／A 调单簧管",
    relation: "原作",
    difficulty: "高级",
    fileRole: "来源目录",
    sourceName: "IMSLP",
    sourceUrl: "https://imslp.org/wiki/Clarinet_Sonata_No.1%2C_Op.120_No.1_(Brahms%2C_Johannes)",
    license: "各版本及文件请查看原页面",
    notes: null,
    fileKey: null,
    fileName: null,
    fileSize: null,
    mimeType: null,
    createdAt,
  },
  {
    id: 4,
    title: "单簧管、中提琴与钢琴三重奏",
    originalTitle: "Kegelstatt Trio",
    composer: "沃尔夫冈·阿玛多伊斯·莫扎特 / Wolfgang Amadeus Mozart",
    catalogue: "K.498",
    period: "古典",
    genre: "三重奏",
    instrumentation: "室内乐",
    clarinetType: "A 调单簧管",
    relation: "原作",
    difficulty: "高级",
    fileRole: "来源目录",
    sourceName: "IMSLP",
    sourceUrl: "https://imslp.org/wiki/Trio_for_Clarinet%2C_Viola_and_Piano%2C_K.498_(Mozart%2C_Wolfgang_Amadeus)",
    license: "各版本及文件请查看原页面",
    notes: null,
    fileKey: null,
    fileName: null,
    fileSize: null,
    mimeType: null,
    createdAt,
  },
  {
    id: 5,
    title: "单簧管五重奏",
    originalTitle: "Clarinet Quintet in A major",
    composer: "沃尔夫冈·阿玛多伊斯·莫扎特 / Wolfgang Amadeus Mozart",
    catalogue: "K.581",
    period: "古典",
    genre: "五重奏",
    instrumentation: "室内乐",
    clarinetType: "A 调单簧管",
    relation: "原作",
    difficulty: "高级",
    fileRole: "来源目录",
    sourceName: "IMSLP",
    sourceUrl: "https://imslp.org/wiki/Clarinet_Quintet%2C_K.581_(Mozart%2C_Wolfgang_Amadeus)",
    license: "各版本及文件请查看原页面",
    notes: null,
    fileKey: null,
    fileName: null,
    fileSize: null,
    mimeType: null,
    createdAt,
  },
  {
    id: 6,
    title: "大二重协奏曲",
    originalTitle: "Grand Duo Concertant",
    composer: "卡尔·马利亚·冯·韦伯 / Carl Maria von Weber",
    catalogue: "Op.48",
    period: "浪漫",
    genre: "二重奏",
    instrumentation: "单簧管与钢琴",
    clarinetType: "降 B 调单簧管",
    relation: "原作",
    difficulty: "专业级",
    fileRole: "来源目录",
    sourceName: "IMSLP",
    sourceUrl: "https://imslp.org/wiki/Grand_Duo_Concertant%2C_Op.48_(Weber%2C_Carl_Maria_von)",
    license: "各版本及文件请查看原页面",
    notes: null,
    fileKey: null,
    fileName: null,
    fileSize: null,
    mimeType: null,
    createdAt,
  },
];


function workKey(score: ScoreView) {
  if (!score.catalogue) return score.sourceUrl;
  const composer = score.composer.split(" / ")[0];
  return `${composer}|${score.catalogue.toLocaleLowerCase().replace(/\s/g, "")}`;
}

const featuredUrls = new Set(FEATURED_SCORES.map((score) => score.sourceUrl));
const featuredIds = new Set(FEATURED_SCORES.map((score) => score.id));
const featuredWorks = new Set(FEATURED_SCORES.map(workKey));
const featured = FEATURED_SCORES.map((score) => {
  const imported = IMSLP_SCORES.find((item) => item.sourceUrl === score.sourceUrl || workKey(item) === workKey(score));
  return imported ? { ...score, composer: imported.composer } : score;
});

export const EXAMPLE_SCORES: ScoreView[] = [
  ...featured,
  ...IMSLP_SCORES.filter((score) => !featuredUrls.has(score.sourceUrl) && !featuredIds.has(score.id) && !featuredWorks.has(workKey(score))),
];
