import { describe, expect, it } from "vitest";
import { graphqlEnumValues } from "./enumValues";

describe("graphqlEnumValues", () => {
  it("大文字の名前に、DB の値を対応させる", () => {
    expect(graphqlEnumValues(["female", "dark_brown"])).toEqual({
      FEMALE: { value: "female" },
      DARK_BROWN: { value: "dark_brown" },
    });
  });

  it.each(["darkBrown", "dark-brown", "Female", "1st", ""])(
    "元の値に戻せない値（%s）は、スキーマを作るときに失敗させる",
    (value) => {
      expect(() => graphqlEnumValues([value])).toThrow();
    },
  );
});
