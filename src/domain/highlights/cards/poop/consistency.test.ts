import { describe, expect, it } from "vitest";
import type { HighlightPoopRecord } from "@/domain/highlights/sources";
import {
  addDays,
  localDateToUtcMidnight,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { POOP_CONSISTENCY_HIGHLIGHTS } from "./consistency";

type Consistency = HighlightPoopRecord["consistency"];

const TODAY = "2026-12-22";

/** `daysAgo` 日前のうんち */
const poop = (
  daysAgo: number,
  consistency: Consistency = "normal",
): HighlightPoopRecord => ({
  occurredAt: localDateToUtcMidnight(addDays(parseDateOnly(TODAY), -daysAgo)),
  consistency,
  amount: null,
  color: null,
  hasBlood: false,
  hasForeignObject: false,
});

/** 1 日に 1 回ずつ、`states` の順に記録し、最後が `lastDaysAgo` 日前になるもの */
const daily = (states: Consistency[], lastDaysAgo = 0) =>
  states.map((state, index) =>
    poop(lastDaysAgo + states.length - 1 - index, state),
  );

const repeat = (count: number, state: Consistency = "normal") =>
  Array<Consistency>(count).fill(state);

const evaluate = (poopRecords: HighlightPoopRecord[]) =>
  evaluateHighlightSet(POOP_CONSISTENCY_HIGHLIGHTS, {
    today: TODAY,
    sources: { poopRecords },
  });

/** 指定した種類のカード。出ていなければ undefined。記録は古い順に渡す */
const find = (kind: string, poopRecords: HighlightPoopRecord[]) =>
  evaluate(poopRecords).find((highlight) => highlight.kind === kind);

it("記録がなければ、何も出さない", () => {
  expect(evaluate([])).toEqual([]);
});

describe("「ふつう」以外が続いた", () => {
  const kind = "poopUnusualConsistencyRun";

  it("続いた状態の名前を並べ、その前に続いていた「ふつう」と一緒に帯にする", () => {
    const records = daily(["hard", ...repeat(6), "liquid", "soft", "soft"]);

    expect(find(kind, records)).toEqual({
      kind,
      group: "attention",
      recordTypes: ["poop"],
      recordedAt: poop(0).occurredAt,
      hides: [
        { kind: "poopConsistencyWeekChanged", topic: "soft" },
        { kind: "poopConsistencyWeekChanged", topic: "liquid" },
      ],
      text: "「柔らかい」「液体」が、3回続きました。",
      chart: {
        type: "share",
        segments: [
          { label: "ふつう", value: 6, valueText: "6回", isEmphasized: false },
          {
            label: "柔らかい",
            value: 2,
            valueText: "2回",
            isEmphasized: true,
          },
          { label: "液体", value: 1, valueText: "1回", isEmphasized: true },
        ],
      },
    });
  });

  it("3 回から出し、「硬い」も数える", () => {
    expect(find(kind, daily(["normal", "hard", "hard"]))).toBe(undefined);
    expect(find(kind, daily(["hard", "hard", "hard"]))).toMatchObject({
      text: "「硬い」が、3回続きました。",
      chart: { segments: [{ label: "硬い", valueText: "3回" }] },
    });
  });

  it("「ふつう」に戻ったら出さない", () => {
    expect(find(kind, daily([...repeat(4, "soft"), "normal"]))).toBe(undefined);
  });

  it("最後の記録から 7 日たったら出さない", () => {
    expect(find(kind, daily(repeat(3, "soft"), 6))).not.toBe(undefined);
    expect(find(kind, daily(repeat(3, "soft"), 7))).toBe(undefined);
  });
});

describe("前の 7 日との、状態の違い", () => {
  const kind = "poopConsistencyWeekChanged";
  /** きのうまでの 7 日と、その前の 7 日の記録。1 日に 1 回ずつ */
  const weeks = (previous: Consistency[], current: Consistency[]) => [
    ...daily(previous, 8),
    ...daily(current, 1),
  ];

  it("増えた状態の回数を、前の 7 日と比べる", () => {
    const records = weeks(
      ["soft", ...repeat(4)],
      ["soft", ...repeat(2), "soft", "soft"],
    );

    expect(find(kind, records)).toMatchObject({
      group: "difference",
      recordedAt: poop(1).occurredAt,
      text: "「柔らかい」が、前の7日より2回増えています。",
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              { label: "この7日", valueText: "3回", isEmphasized: true },
              { label: "前の7日", valueText: "1回", isEmphasized: false },
            ],
          },
        ],
      },
    });
  });

  it("差が 1 回なら出さない。途中のきょうの記録は数えない", () => {
    const records = weeks(repeat(5), [...repeat(4), "soft"]);

    expect(find(kind, records)).toBe(undefined);
    expect(find(kind, [...records, poop(0, "soft")])).toBe(undefined);
  });

  it("どちらかの週の記録が 5 回に満たなければ出さない", () => {
    const soft = repeat(5, "soft");

    expect(find(kind, weeks(repeat(5), soft))).not.toBe(undefined);
    expect(find(kind, weeks(repeat(4), soft))).toBe(undefined);
    expect(find(kind, weeks(repeat(5), soft.slice(1)))).toBe(undefined);
  });

  it("減ったときは「減っています」と伝えるが、増えた状態があればそちらを伝える", () => {
    const previous: Consistency[] = [...repeat(4, "soft"), ...repeat(3)];

    expect(find(kind, weeks(previous, repeat(7)))?.text).toBe(
      "「柔らかい」が、前の7日より4回減っています。",
    );
    expect(
      find(kind, weeks(previous, [...repeat(5), "liquid", "liquid"]))?.text,
    ).toBe("「液体」が、前の7日より2回増えています。");
  });

  it("増えた状態が 2 つあれば、差の大きいほうを伝える", () => {
    expect(
      find(
        kind,
        weeks(repeat(5), [...repeat(2, "hard"), ...repeat(3, "liquid")]),
      )?.text,
    ).toBe("「液体」が、前の7日より3回増えています。");
  });

  it("「ふつう」の回数の違いは伝えない", () => {
    expect(find(kind, weeks(repeat(7), repeat(5)))).toBe(undefined);
  });
});

describe("「ふつう」に戻った", () => {
  const kind = "poopConsistencyRecovered";

  it("続いた「ふつう」を塗り、その前の状態を枠にする", () => {
    const records = daily([
      "liquid",
      "normal",
      ...repeat(3, "soft"),
      ...repeat(5),
    ]);

    expect(find(kind, records)).toMatchObject({
      group: "difference",
      recordedAt: poop(0).occurredAt,
      text: "「柔らかい」のあと、5回続けて「ふつう」です。",
      chart: {
        type: "count",
        filledCount: 5,
        outlinedCount: 3,
        note: "塗りは「ふつう」 5回、枠はその前の「柔らかい」 3回",
      },
    });
  });

  it("その前の状態がいくつもあれば、すべて並べる", () => {
    expect(find(kind, daily(["liquid", "soft", ...repeat(6)]))).toMatchObject({
      text: "「柔らかい」「液体」のあと、6回続けて「ふつう」です。",
      chart: {
        note: "塗りは「ふつう」 6回、枠はその前の「柔らかい」「液体」 2回",
      },
    });
  });

  it("「ふつう」が 5 回に満たないときと、ずっと「ふつう」のときは出さない", () => {
    expect(find(kind, daily(["soft", ...repeat(4)]))).toBe(undefined);
    expect(find(kind, daily(repeat(9)))).toBe(undefined);
  });

  it("5 回目の「ふつう」から 7 日間だけ出す", () => {
    expect(find(kind, daily(["soft", ...repeat(11)]))?.text).toBe(
      "「柔らかい」のあと、11回続けて「ふつう」です。",
    );
    expect(find(kind, daily(["soft", ...repeat(12)]))).toBe(undefined);
  });
});

describe("30 日の状態の割合", () => {
  const kind = "poopConsistencyShare";

  it("いちばん多い状態を強調し、多い順に並べる", () => {
    const records = daily(["hard", ...repeat(17), "soft", "soft"]);

    expect(find(kind, records)).toMatchObject({
      group: "habit",
      recordedAt: poop(0).occurredAt,
      text: "この30日は、9割が「ふつう」でした。",
      chart: {
        type: "share",
        segments: [
          { label: "ふつう", valueText: "85%", isEmphasized: true },
          { label: "柔らかい", valueText: "10%", isEmphasized: false },
          { label: "硬い", valueText: "5%", isEmphasized: false },
        ],
      },
    });
  });

  it("記録が 10 回に満たなければ出さない", () => {
    expect(find(kind, daily(repeat(9)))).toBe(undefined);
    expect(find(kind, daily(repeat(10)))?.text).toBe(
      "この30日は、すべて「ふつう」でした。",
    );
  });

  it("「ふつう」以外がいちばん多ければ、その状態で伝える", () => {
    expect(find(kind, daily([...repeat(3), ...repeat(7, "soft")]))?.text).toBe(
      "この30日は、7割が「柔らかい」でした。",
    );
  });

  it("いちばん多い状態が 2 つあれば出さない", () => {
    expect(find(kind, daily([...repeat(5), ...repeat(5, "soft")]))).toBe(
      undefined,
    );
  });
});
