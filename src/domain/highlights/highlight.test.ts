import { expect, it } from "vitest";
import { type Highlight, sortHighlights } from "./highlight";

const highlight = (
  text: string,
  group: Highlight["group"],
  recordedDate = "2026-12-01",
  placement?: Highlight["placement"],
): Highlight => ({
  kind: "shampooYearCount",
  group,
  recordTypes: ["shampoo"],
  text,
  chart: null,
  recordedAt: new Date(`${recordedDate}T00:00:00Z`),
  placement,
});

const textsOf = (...highlights: Highlight[]) =>
  sortHighlights(highlights).map(({ text }) => text);

it("誕生日の当日 → 気にしておきたいこと → いつもとの違い → 節目と予定 → 習慣と傾向 → 変化のないもの、の順に並べる", () => {
  expect(
    textsOf(
      highlight("変化なし", "difference", "2026-12-20", "last"),
      highlight("習慣", "habit"),
      highlight("節目", "milestone"),
      highlight("違い", "difference"),
      highlight("気になる", "attention"),
      highlight("誕生日", "milestone", "2023-12-22", "first"),
    ),
  ).toEqual(["誕生日", "気になる", "違い", "節目", "習慣", "変化なし"]);
});

it("同じまとまりの中では、もとになった記録の新しい順。同じ日時なら渡した順", () => {
  expect(
    textsOf(
      highlight("古い", "habit", "2026-12-01"),
      highlight("新しい 1", "habit", "2026-12-02"),
      highlight("新しい 2", "habit", "2026-12-02"),
    ),
  ).toEqual(["新しい 1", "新しい 2", "古い"]);
});
