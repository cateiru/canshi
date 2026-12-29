import { describe, expect, it } from "vitest";
import {
  fromGraphqlEnum,
  fromGraphqlNameEnum,
  graphqlEnumValues,
  graphqlNameEnumValues,
  toGraphqlEnum,
} from "./enumValues";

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

it("画面で、GraphQL の値と DB の値を変え合える", () => {
  expect(fromGraphqlEnum("DARK_BROWN")).toBe("dark_brown");
  expect(toGraphqlEnum("dark_brown")).toBe("DARK_BROWN");
});

it("画面で、コードの中の名前から作った GraphQL の値を、元の名前に戻せる", () => {
  for (const name of ["memo", "medicationDose"]) {
    const [value] = Object.keys(graphqlNameEnumValues([name]));
    expect(fromGraphqlNameEnum(value)).toBe(name);
  }
});
