import { createHash, randomInt } from "node:crypto";

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const salt = "clarinet-archive-activation-v1:";
const countArgument = process.argv.find((argument) => argument.startsWith("--count="));
const count = Math.max(1, Math.min(100, Number(countArgument?.split("=")[1] ?? 1) || 1));

for (let index = 0; index < count; index += 1) {
  const raw = Array.from({ length: 16 }, () => alphabet[randomInt(alphabet.length)]).join("");
  const code = raw.match(/.{4}/g).join("-");
  const hash = createHash("sha256").update(`${salt}${raw}`).digest("hex");
  console.log(`激活码：${code}`);
  console.log(`摘要：  "${hash}",\n`);
}

console.log("请只把摘要加入 src/lib/activationCodes.ts；激活码通过私下渠道发给用户，不要提交到仓库。");
