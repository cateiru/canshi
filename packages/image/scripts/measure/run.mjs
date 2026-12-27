// 画像を続けて送り、かかった時間を表にする。使い方は README.md の「本番で測る」を参照。
//   node scripts/measure/run.mjs [--url http://localhost:8787] [--times 3] [--op thumbnail] <画像>…
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    url: { type: "string", default: "http://localhost:8787" },
    times: { type: "string", default: "3" },
    // thumbnail・square・jpeg（HEIC だけ）
    op: { type: "string", default: "thumbnail" },
  },
});
if (positionals.length === 0) {
  console.error("画像のファイルを指定してください");
  process.exit(1);
}

const rows = [];
for (const path of positionals) {
  const body = await readFile(path);
  for (let i = 1; i <= Number(values.times); i++) {
    const started = performance.now();
    const response = await fetch(new URL(`/${values.op}`, values.url), {
      method: "POST",
      body,
    });
    const result = await response.arrayBuffer();
    rows.push({
      画像: basename(path),
      回: i,
      ステータス: response.status,
      "合計（ms）": Math.round(performance.now() - started),
      "送った大きさ（KB）": Math.round(body.length / 1024),
      "返った大きさ（KB）": Math.round(result.byteLength / 1024),
      内訳: response.headers.get("Server-Timing") ?? "",
    });
  }
}
// 1 行目は、コンテナが止まっていれば起動の時間を含む
console.table(rows);
