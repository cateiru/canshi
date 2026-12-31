import { describe, expect, it, vi } from "vitest";
import type { Cat } from "@/db/schema";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { createHighlightClock } from "./clock";
import { defineHighlightSet, type HighlightCard } from "./definition";
import type { HighlightSources } from "./sources";

const content = {
  text: "文",
  chart: null,
  recordedAt: new Date("2026-12-01T00:00:00Z"),
};

const card = (
  kind: string,
  options: Partial<HighlightCard<string>> = {},
): HighlightCard<string> => ({
  kind,
  group: "habit",
  recordTypes: ["shampoo"],
  evaluate: () => content,
  ...options,
});

const today = "2026-12-22";
const kindsOf = (highlights: { kind: string }[]) =>
  highlights.map(({ kind }) => kind);

describe("defineHighlightSet", () => {
  it("条件を満たしたカードだけを、定義の種類・まとまり・記録を付けて返す", () => {
    const set = defineHighlightSet(
      () => "input",
      [
        card("shown", {
          evaluate: (input) => ({ ...content, text: input }),
        }),
        card("hidden", { evaluate: () => null }),
      ],
    );

    expect(set.kinds).toEqual(["shown", "hidden"]);
    expect(evaluateHighlightSet(set, { today })).toEqual([
      {
        ...content,
        kind: "shown",
        group: "habit",
        recordTypes: ["shampoo"],
        text: "input",
      },
    ]);
  });

  it("もとになる記録がなければ、カードを 1 枚も求めない", () => {
    const evaluate = vi.fn();
    const set = defineHighlightSet(() => null, [card("a", { evaluate })]);

    expect(evaluateHighlightSet(set, { today })).toEqual([]);
    expect(evaluate).not.toHaveBeenCalled();
  });

  it("メモリーへ移した猫には、出すと決めたカードだけを出す", () => {
    const set = defineHighlightSet(
      () => "input",
      [card("health"), card("memory", { isShownForMemorial: true })],
    );

    expect(
      kindsOf(
        evaluateHighlightSet(set, {
          today,
          cat: { memorialDate: "2026-12-01" },
        }),
      ),
    ).toEqual(["memory"]);
    expect(kindsOf(evaluateHighlightSet(set, { today }))).toEqual([
      "health",
      "memory",
    ]);
  });

  it("求められなかったカードだけを飛ばし、その種類を知らせる", () => {
    const error = new Error("不具合");
    const fail = () => {
      throw error;
    };
    const cards = [card("a"), card("b", { evaluate: fail }), card("c")];
    const onError = vi.fn();
    const evaluate = (set: ReturnType<typeof defineHighlightSet>) =>
      set.evaluate(
        {} as HighlightSources,
        {
          cat: { memorialDate: null } as Cat,
          today: { year: 2026, month: 12, day: 22 },
          clock: createHighlightClock(new Date("2026-12-22T00:00:00Z")),
        },
        onError,
      );

    expect(kindsOf(evaluate(defineHighlightSet(() => "input", cards)))).toEqual(
      ["a", "c"],
    );
    expect(onError.mock.calls).toEqual([[error, ["b"]]]);

    onError.mockClear();
    expect(evaluate(defineHighlightSet<string>(fail, cards))).toEqual([]);
    expect(onError.mock.calls).toEqual([[error, ["a", "b", "c"]]]);
  });
});
