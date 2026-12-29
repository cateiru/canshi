import { expect, it } from "vitest";
import { HIGHLIGHT_SETS } from ".";

it("カードの種類の名前は、すべての組を通して重ならない", () => {
  const kinds = HIGHLIGHT_SETS.flatMap((set) => set.kinds);

  expect(kinds.filter((kind, index) => kinds.indexOf(kind) !== index)).toEqual(
    [],
  );
  expect(kinds.filter((kind) => !/^[a-z][a-zA-Z0-9]*$/.test(kind))).toEqual([]);
});
