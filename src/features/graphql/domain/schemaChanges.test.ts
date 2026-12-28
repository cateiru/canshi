import { describe, expect, it } from "vitest";
import { compareGraphqlSchemas } from "./schemaChanges";

const BASE = `
  type Query { cat(id: ID!): Cat }
  type Cat { id: ID! name: String! sex: Sex! }
  enum Sex { male female }
`;

describe("compareGraphqlSchemas", () => {
  it("変更がないとき・項目を足したときは、何も返さない", () => {
    expect(compareGraphqlSchemas(BASE, BASE)).toEqual({
      breaking: [],
      dangerous: [],
    });
    expect(
      compareGraphqlSchemas(
        BASE,
        BASE.replace("name: String!", "name: String! breed: String"),
      ),
    ).toEqual({ breaking: [], dangerous: [] });
  });

  it.each([
    ["項目の削除", BASE.replace("name: String!", "")],
    ["型の変更", BASE.replace("name: String!", "name: Int!")],
    [
      "null になりうる項目への変更",
      BASE.replace("name: String!", "name: String"),
    ],
    ["必須の引数の追加", BASE.replace("id: ID!)", "id: ID!, year: Int!)")],
    ["enum の値の削除", BASE.replace("male female", "male")],
  ])("%s は、互換性を壊す変更にする", (_name, current) => {
    expect(compareGraphqlSchemas(BASE, current).breaking).toHaveLength(1);
  });

  it("enum の値の追加は、影響しうる変更にする", () => {
    const changes = compareGraphqlSchemas(
      BASE,
      BASE.replace("male female", "male female unknown"),
    );

    expect(changes.breaking).toEqual([]);
    expect(changes.dangerous).toHaveLength(1);
  });
});
