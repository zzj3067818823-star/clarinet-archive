import { ACTIVATION_CODE_HASHES } from "@/lib/activationCodes";

export const ACTIVATION_STORAGE_KEY = "clarinet-archive-activated-v1";
export const ACTIVATION_HASH_SALT = "clarinet-archive-activation-v1:";

export function normalizeActivationCode(code: string) {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export async function hashActivationCode(code: string) {
  if (!globalThis.crypto?.subtle) throw new Error("当前浏览器不支持安全校验，请使用新版浏览器并通过 HTTPS 打开网站。");
  const normalized = normalizeActivationCode(code);
  const bytes = new TextEncoder().encode(`${ACTIVATION_HASH_SALT}${normalized}`);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function verifyActivationCode(code: string, validHashes: readonly string[] = ACTIVATION_CODE_HASHES) {
  const normalized = normalizeActivationCode(code);
  if (normalized.length < 16) return false;
  const hash = await hashActivationCode(normalized);
  return validHashes.includes(hash);
}
