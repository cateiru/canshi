// @vitest-environment node
import path from "node:path";
import { lexicographicSortSchema, printSchema } from "graphql";
import { describe, expect, it } from "vitest";
import { EXTERNAL_RESTRICTION } from "@/features/external-access/presentation/graphql/restriction";
import { createGraphqlSchema } from "./schema";

/*
 * リポジトリの `schema.graphql`（画面・スマホアプリ用）と `schema.external.graphql`（外部接続の API 用）は、
 * `pnpm graphql:schema`（このテストを `--update` で実行する）で書き出す。
 * 書き出し忘れると、`pnpm test` と CI がここで失敗する
 */
describe.each([
  { file: "schema.graphql", schema: createGraphqlSchema() },
  {
    file: "schema.external.graphql",
    schema: createGraphqlSchema(EXTERNAL_RESTRICTION),
  },
])("$file", ({ file, schema }) => {
  it("コードのスキーマと一致する（違うときは pnpm graphql:schema で書き出す）", async () => {
    // 定義の順番を変えただけで差分が出ないよう、名前の順に並べる
    const sdl = printSchema(lexicographicSortSchema(schema));

    await expect(`${sdl}\n`).toMatchFileSnapshot(
      path.resolve(process.cwd(), file),
    );
  });
});
