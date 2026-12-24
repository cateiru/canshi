// @vitest-environment node
import { printSchema } from "graphql";
import { describe, expect, it } from "vitest";
import { createGraphqlSchema } from "./schema";

describe("createGraphqlSchema", () => {
  // `next dev` では、ファイルを変えるたびに同じ定義からスキーマを作り直す
  it("何度作っても同じスキーマになる", () => {
    expect(printSchema(createGraphqlSchema())).toBe(
      printSchema(createGraphqlSchema()),
    );
  });
});
