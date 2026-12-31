import { describe, expect, it } from "vitest";
import { arrangeHighlights, type Highlight } from "./highlight";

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
  arrangeHighlights(highlights).map(({ text }) => text);

const card = (text: string, values: Partial<Highlight>): Highlight => ({
  ...highlight(text, "difference"),
  kind: text,
  ...values,
});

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

describe("先頭の 3 件", () => {
  it("1 つの記録から 1 枚ずつにし、残りは順番を変えずに後ろへ並べる", () => {
    expect(
      textsOf(
        card("うんち 1", { recordTypes: ["poop"], group: "attention" }),
        card("うんち 2", { recordTypes: ["poop"], group: "attention" }),
        card("うんち 3", { recordTypes: ["poop"] }),
        card("ごはん 1", { recordTypes: ["feeding"] }),
        card("水", { recordTypes: ["water"], group: "habit" }),
        card("体重", { recordTypes: ["weight"], group: "habit" }),
      ),
    ).toEqual(["うんち 1", "ごはん 1", "水", "うんち 2", "うんち 3", "体重"]);
  });

  it("2 つの記録をまたぐカードは、どちらの記録とも重ならないようにする", () => {
    expect(
      textsOf(
        card("嘔吐とごはん", { recordTypes: ["vomit", "feeding"] }),
        card("ごはん", { recordTypes: ["feeding"] }),
        card("嘔吐", { recordTypes: ["vomit"] }),
        card("水", { recordTypes: ["water"] }),
      ),
    ).toEqual(["嘔吐とごはん", "水", "ごはん", "嘔吐"]);
  });

  it("違う記録のカードが足りなければ、もとの順で埋める。変化のないカードは前に出さない", () => {
    expect(
      textsOf(
        card("うんち 1", { recordTypes: ["poop"] }),
        card("うんち 2", { recordTypes: ["poop"] }),
        card("変化なし", { recordTypes: ["feeding"], placement: "last" }),
      ),
    ).toEqual(["うんち 1", "うんち 2", "変化なし"]);
  });
});

describe("省くカード", () => {
  it("topic を書いたときは、同じもののことを伝えているカードだけを省く", () => {
    const hides = [{ kind: "b", topic: "涙目" }];

    expect(textsOf(card("a", { hides }), card("b", {}))).toEqual(["a", "b"]);
    expect(textsOf(card("a", { hides }), card("b", { topic: "下痢" }))).toEqual(
      ["a", "b"],
    );
    expect(textsOf(card("a", { hides }), card("b", { topic: "涙目" }))).toEqual(
      ["a"],
    );
  });

  it("省かれたカードは、ほかのカードを省かない", () => {
    expect(
      textsOf(
        card("a", { hides: [{ kind: "b" }] }),
        card("b", { hides: [{ kind: "c" }] }),
        card("c", {}),
      ),
    ).toEqual(["a", "c"]);
  });
});
