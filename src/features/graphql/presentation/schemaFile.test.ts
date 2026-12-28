// @vitest-environment node
import path from "node:path";
import { lexicographicSortSchema, printSchema } from "graphql";
import { describe, expect, it } from "vitest";
import { createGraphqlSchema } from "./schema";

/*
 * リポジトリの `schema.graphql` は、`pnpm graphql:schema`（このテストを `--update` で実行する）で書き出す。
 * 書き出し忘れると、`pnpm test` と CI がここで失敗する
 */
describe("schema.graphql", () => {
  it("コードのスキーマと一致する（違うときは pnpm graphql:schema で書き出す）", async () => {
    // 定義の順番を変えただけで差分が出ないよう、名前の順に並べる
    const sdl = printSchema(lexicographicSortSchema(createGraphqlSchema()));

    await expect(`${sdl}\n`).toMatchFileSnapshot(
      path.resolve(process.cwd(), "schema.graphql"),
    );
  });
});
