import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  generateCatCoatSwift,
  generateIllustrationSwift,
} from "./generateSwift";

const OUTPUT = path.resolve(
  process.cwd(),
  "packages/ios/CANSHI/CANSHI/Design/Illustrations",
);

/*
 * iOS アプリのアイコンの形と毛色は、Web の定義（RecordIcons・CoatArt）から `pnpm ios:illustrations`
 * （このテストを `--update` で実行する）で書き出す。書き出し忘れると、`pnpm test` と CI がここで失敗する
 */
describe("iOS アプリのアイコン（違うときは pnpm ios:illustrations で書き出す）", () => {
  it("アイコンの形が Web と一致する", async () => {
    await expect(generateIllustrationSwift()).toMatchFileSnapshot(
      path.join(OUTPUT, "Illustration.generated.swift"),
    );
  });

  it("毛色が Web と一致する", async () => {
    const tokensCss = readFileSync(
      path.resolve(process.cwd(), "packages/shared/src/styles/tokens.css"),
      "utf8",
    );

    await expect(generateCatCoatSwift(tokensCss)).toMatchFileSnapshot(
      path.join(OUTPUT, "CatCoat.generated.swift"),
    );
  });
});
