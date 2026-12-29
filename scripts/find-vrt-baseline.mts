// VRT（.github/workflows/vrt.yml）で、撮った画像を比べる元のコミットを決めるスクリプト（選び方は vrtBaseline.mts）。
//
// reg-suit に渡すため、次の環境変数を GitHub Actions のジョブに書き出す（e2e/configs/regconfig*.json が使う）。
//   VRT_ACTUAL_KEY   今撮ったコミット
//   VRT_EXPECTED_KEY 比べる元のコミット。見つからなければ空
//
// PR では、ベースのブランチのコミットを VRT_BASE_SHA で受け取る。なければ、main への push とみなす。
//
// 使い方（手元では、選んだコミットを表示するだけ）:
//   S3_PATH_PREFIX=canshi/vrt REPORT_DOMAIN=storage.cateiru.dev pnpm vrt:baseline
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import {
  baselineCandidates,
  findBaseline,
  snapshotExists,
} from "./vrtBaseline.mts";

const { S3_PATH_PREFIX, REPORT_DOMAIN, VRT_BASE_SHA, GITHUB_ENV } = process.env;
if (!S3_PATH_PREFIX || !REPORT_DOMAIN) {
  console.error("S3_PATH_PREFIX と REPORT_DOMAIN を指定してください");
  process.exit(2);
}

const git = (...args: string[]) =>
  execFileSync("git", args, { encoding: "utf8" });

const actual = git("rev-parse", "HEAD").trim();
const expected = await findBaseline(
  baselineCandidates(git, VRT_BASE_SHA),
  (commit) =>
    snapshotExists(
      `https://${REPORT_DOMAIN}/${S3_PATH_PREFIX}/${commit}/out.json`,
    ),
);

console.log(`今撮ったコミット: ${actual}`);
console.log(
  expected
    ? `比べる元: ${git("log", "-1", "--format=%H %cI %s", expected).trim()}`
    : "比べる元の画像が見つかりませんでした",
);
if (GITHUB_ENV) {
  appendFileSync(
    GITHUB_ENV,
    `VRT_ACTUAL_KEY=${actual}\nVRT_EXPECTED_KEY=${expected ?? ""}\n`,
  );
}
