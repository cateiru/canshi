import { expect, it } from "vitest";
import { memoRecordsHref } from "./paths";

it("絞り込まなければ、パラメータを付けない", () => {
  expect(memoRecordsHref("cat-1")).toBe("/cats/cat-1/memo-records");
  expect(memoRecordsHref("cat-1", { labelId: "a&b" })).toBe(
    "/cats/cat-1/memo-records?label=a%26b",
  );
});
