import type { ScoreView } from "@contracts/score";
import { normalizeSearchText } from "@/lib/catalogue";

export type RecognizedScoreFields = Partial<Pick<ScoreView,
  "title" | "originalTitle" | "composer" | "catalogue" | "license" |
  "instrumentation" | "genre" | "period" | "clarinetType" | "relation" | "difficulty"
>>;

export type ScoreRecognitionResult = {
  fields: RecognizedScoreFields;
  contentExamined: boolean;
  contentError: boolean;
};

function compact(value: string) {
  return normalizeSearchText(value).replace(/[^\p{Letter}\p{Number}]/gu, "");
}

function catalogueNumber(value: string) {
  return value.match(/\b(?:K\.?\s*\d{1,4}[a-z]?|KV\.?\s*\d{1,4}|Op\.?\s*\d{1,3}(?:\s*No\.?\s*\d+)?|BWV\.?\s*\d{1,4})\b/i)?.[0].replace(/\s+/g, "") ?? "";
}

function withTitle(fields: RecognizedScoreFields, title: string) {
  const cleaned = title.replace(/\s+/g, " ").trim();
  if (!cleaned) return;
  if (/\p{Script=Han}/u.test(cleaned)) fields.title = cleaned;
  else fields.originalTitle = cleaned;
}

export function parseScoreFileName(fileName: string): RecognizedScoreFields {
  const fields: RecognizedScoreFields = {};
  const cleaned = fileName
    .replace(/\.(?:pdf|musicxml|xml|mxl|mscz|mscx)$/i, "")
    .replace(/_/g, " ")
    .replace(/\(\d+\)\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
  fields.catalogue = catalogueNumber(cleaned) || undefined;
  const parts = cleaned.split(/\s*(?:：|:|—|–|\s+-\s+)\s*/).filter(Boolean);
  if (parts.length >= 2) {
    fields.composer = parts[0].trim();
    withTitle(fields, parts.slice(1).join(" ").trim());
  } else {
    withTitle(fields, cleaned);
  }
  return fields;
}

function composerMatches(value: string, catalogueComposer: string) {
  const needle = compact(value);
  if (!needle) return false;
  return catalogueComposer.split("/").some((alias) => {
    const candidate = compact(alias);
    return candidate.includes(needle) || (needle.length > 5 && needle.includes(candidate));
  });
}

function findComposer(value: string, catalogue: ScoreView[]) {
  return catalogue.find((score) => composerMatches(value, score.composer))?.composer;
}

function matchCatalogue(fields: RecognizedScoreFields, rawText: string, catalogue: ScoreView[]) {
  const haystack = compact(rawText);
  const titleNeedle = compact(fields.originalTitle || fields.title || "");
  const candidates = catalogue.filter((score) => {
    if (fields.catalogue && compact(score.catalogue ?? "") !== compact(fields.catalogue)) return false;
    if (fields.composer && !composerMatches(fields.composer, score.composer)) return false;
    return true;
  });
  const ranked = candidates.map((score) => {
    const original = compact(score.originalTitle ?? "");
    const chinese = compact(score.title);
    let rank = 0;
    if (fields.catalogue) rank += 4;
    if (fields.composer) rank += 2;
    if (titleNeedle && original && (titleNeedle.includes(original) || original.includes(titleNeedle))) rank += 8;
    if (original.length >= 8 && haystack.includes(original)) rank += 10;
    if (chinese.length >= 4 && haystack.includes(chinese)) rank += 10;
    return { score, rank };
  }).filter((entry) => entry.rank >= 6 || (fields.catalogue && fields.composer && entry.rank >= 6))
    .sort((a, b) => b.rank - a.rank);
  const match = ranked[0]?.score;
  if (!match) return fields;
  return {
    ...fields,
    title: match.title,
    originalTitle: match.originalTitle,
    composer: match.composer,
    catalogue: match.catalogue,
    instrumentation: match.instrumentation,
    genre: match.genre,
    period: match.period,
    clarinetType: match.clarinetType,
    relation: match.relation,
    difficulty: match.difficulty,
  };
}

function firstText(document: Document, localName: string) {
  return document.getElementsByTagNameNS("*", localName)[0]?.textContent?.trim() ?? "";
}

function recognizeMusicXml(text: string): RecognizedScoreFields {
  const document = new DOMParser().parseFromString(text, "application/xml");
  if (document.querySelector("parsererror")) throw new Error("MusicXML 格式无法解析");
  const fields: RecognizedScoreFields = {};
  withTitle(fields, firstText(document, "work-title") || firstText(document, "movement-title"));
  const creators = [...document.getElementsByTagNameNS("*", "creator")];
  fields.composer = creators.find((creator) => creator.getAttribute("type")?.toLowerCase() === "composer")?.textContent?.trim() || undefined;
  fields.license = firstText(document, "rights") || undefined;
  return fields;
}

function detectLicense(text: string) {
  const cc = text.match(/CC\s*(?:BY|BY-SA|BY-NC|BY-NC-SA|BY-ND|BY-NC-ND|0)\s*\d?(?:\.\d)?/i)?.[0];
  if (cc) return cc.replace(/\s+/g, " ").toUpperCase();
  if (/public domain|公有领域|公共领域/i.test(text)) return "公有领域（请核对具体版本）";
  return "";
}

async function recognizePdf(file: File): Promise<RecognizedScoreFields> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const document = await loadingTask.promise;
  try {
    const metadata = await document.getMetadata();
    const info = metadata.info as Record<string, unknown>;
    const page = await document.getPage(1);
    const content = await page.getTextContent();
    const firstPageText = content.items.map((item) => ("str" in item ? item.str : "")).join(" ").replace(/\s+/g, " ");
    const fields: RecognizedScoreFields = {};
    const title = typeof info.Title === "string" ? info.Title.trim() : "";
    const composer = typeof info.Author === "string" ? info.Author.trim() : "";
    if (title && !/^(untitled|microsoft word|scanner)$/i.test(title)) withTitle(fields, title);
    if (composer && !/^(unknown|user|admin)$/i.test(composer)) fields.composer = composer;
    fields.catalogue = catalogueNumber(firstPageText) || undefined;
    fields.license = detectLicense(`${firstPageText} ${typeof info.Subject === "string" ? info.Subject : ""}`) || undefined;
    return fields;
  } finally {
    await loadingTask.destroy();
  }
}

export async function recognizeScoreFile(file: File, catalogue: ScoreView[]): Promise<ScoreRecognitionResult> {
  const fromName = parseScoreFileName(file.name);
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  let fromContent: RecognizedScoreFields = {};
  let contentExamined = false;
  let contentError = false;
  try {
    if (["xml", "musicxml"].includes(extension)) {
      fromContent = recognizeMusicXml(await file.text());
      contentExamined = true;
    } else if (extension === "pdf") {
      fromContent = await recognizePdf(file);
      contentExamined = true;
    }
  } catch {
    contentError = true;
  }
  const rawText = `${file.name} ${fromContent.originalTitle ?? ""} ${fromContent.title ?? ""}`;
  const merged: RecognizedScoreFields = { ...fromName };
  for (const [key, value] of Object.entries(fromContent) as [keyof RecognizedScoreFields, string | undefined][]) {
    if (value?.trim()) (merged[key] as string | undefined) = value.trim();
  }
  if (!merged.composer) merged.composer = findComposer(rawText, catalogue);
  const matched = matchCatalogue(merged, rawText, catalogue);
  if (!matched.composer && merged.composer) matched.composer = findComposer(merged.composer, catalogue) ?? merged.composer;
  return { fields: matched, contentExamined, contentError };
}
