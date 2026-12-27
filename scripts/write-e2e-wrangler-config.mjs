// E2E・VRT 用の wrangler の設定（wrangler.e2e.toml）を、wrangler.toml から作る（`pnpm e2e:serve`）。
//
// 1 人のユーザーで続けて操作する E2E は、利用者の操作では届かない回数になり、レート制限にかかる。
// レート制限のバインディングがなければ制限しない（src/features/rate-limits/infrastructure/rateLimiter.ts）ため、
// `[[ratelimits]]` だけを除く。ほかは本番と同じにする
import { readFile, writeFile } from "node:fs/promises";

const source = await readFile("wrangler.toml", "utf8");

let isRateLimit = false;
let removedCount = 0;
const lines = source.split("\n").filter((line) => {
  if (line.startsWith("[")) {
    isRateLimit = line.trim() === "[[ratelimits]]";
    removedCount += isRateLimit ? 1 : 0;
  }
  return !isRateLimit;
});

if (removedCount === 0) {
  throw new Error("wrangler.toml に [[ratelimits]] が見つかりません。");
}
await writeFile(
  "wrangler.e2e.toml",
  `# scripts/write-e2e-wrangler-config.mjs が wrangler.toml から作る。直接変えない\n${lines.join("\n")}`,
);
