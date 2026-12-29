// 2 つの schema.graphql を比べ、互換性を壊す変更があれば失敗するスクリプト。CI（.github/workflows/ci.yml の
// graphql-schema）が、PR のベースのスキーマと比べるのに使う。
//
// 使い方:
//   pnpm graphql:check <比べる元の schema.graphql> [<今の schema.graphql>] [--allow-breaking]
//
// 手元で main と比べるとき:
//   git show origin/main:schema.graphql > /tmp/base.graphql && pnpm graphql:check /tmp/base.graphql
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { compareGraphqlSchemas } from "../src/features/graphql/domain/schemaChanges.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { "allow-breaking": { type: "boolean", default: false } },
});
const [basePath, currentPath = "schema.graphql"] = positionals;
if (!basePath) {
  console.error("比べる元の schema.graphql を指定してください");
  process.exit(2);
}

const { breaking, dangerous } = compareGraphqlSchemas(
  readFileSync(basePath, "utf8"),
  readFileSync(currentPath, "utf8"),
);

// GitHub Actions では、PR の画面に注釈として出す
const annotate = (level: "error" | "warning", message: string) =>
  console.log(process.env.GITHUB_ACTIONS ? `::${level}::${message}` : message);

for (const description of dangerous) {
  annotate("warning", `アプリによっては影響する変更: ${description}`);
}
for (const description of breaking) {
  annotate(
    values["allow-breaking"] ? "warning" : "error",
    `互換性を壊す変更: ${description}`,
  );
}

if (breaking.length === 0) {
  console.log("GraphQL の互換性を壊す変更はありません");
} else if (values["allow-breaking"]) {
  console.log("互換性を壊す変更がありますが、許可されているため通します");
} else {
  console.error(
    "古い版のスマホアプリや、API を使うプログラムが動かなくなります。項目は消さずに残し、新しい項目を足してください。" +
      "わざと壊すときは、PR に graphql-breaking-change のラベルを付けて、このジョブを再実行してください",
  );
  process.exit(1);
}
