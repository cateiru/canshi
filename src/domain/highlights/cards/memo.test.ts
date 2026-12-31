import { describe, expect, it } from "vitest";
import type {
  HighlightDayChart,
  HighlightRankingChart,
} from "@/domain/highlights/charts";
import type {
  HighlightMemo,
  HighlightMemoLabel,
} from "@/domain/highlights/sources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { memo } from "@/testing/highlights/memo";
import { MEMO_HIGHLIGHTS } from "./memo";

const TODAY = "2026-12-22";

type Options = {
  memos?: HighlightMemo[];
  memoLabels?: HighlightMemoLabel[];
  today?: string;
  memorialDate?: string;
};

const evaluate = ({
  memos = [memo("2026-11-01")],
  memoLabels = [],
  today = TODAY,
  memorialDate,
}: Options) =>
  evaluateHighlightSet(MEMO_HIGHLIGHTS, {
    today,
    cat: { memorialDate: memorialDate ?? null },
    sources: { memos, memoLabels },
  });

/** 指定した種類のカード。出ていなければ undefined */
const find = (kind: string, options: Options) =>
  evaluate(options).find((highlight) => highlight.kind === kind);

const textsOf = (options: Options) => evaluate(options).map(({ text }) => text);

it("メモがなければ、何も出さない", () => {
  expect(evaluate({ memos: [] })).toEqual([]);
});

describe("ラベルの付いたメモの数", () => {
  const kind = "memoLabelCount";

  const label = (
    name: string,
    count: number,
    previousCount = count,
    latestAt = new Date("2026-12-20T21:00:00Z"),
  ): HighlightMemoLabel => ({ name, count, previousCount, latestAt });

  const itemsOf = (memoLabels: HighlightMemoLabel[]) =>
    (
      find(kind, { memoLabels })?.chart as HighlightRankingChart | null
    )?.items.map(({ label, valueText, isEmphasized }) =>
      isEmphasized ? [label, valueText, "強調"] : [label, valueText],
    );

  it("区切りの数になったラベルの、今の件数を、多い順の横棒と一緒に伝える", () => {
    const latestAt = new Date("2026-12-22T08:00:00Z");

    expect(
      find(kind, {
        memoLabels: [
          label("病院", 2),
          label("日常", 12, 9, latestAt),
          label("おるすばん", 3),
          label("はじめて", 1),
        ],
      }),
    ).toEqual({
      kind,
      group: "habit",
      recordTypes: ["memo"],
      recordedAt: latestAt,
      text: "「日常」のメモが、12件になりました。",
      chart: {
        type: "ranking",
        items: [
          { label: "日常", value: 12, valueText: "12件", isEmphasized: true },
          {
            label: "おるすばん",
            value: 3,
            valueText: "3件",
            isEmphasized: false,
          },
          { label: "病院", value: 2, valueText: "2件", isEmphasized: false },
        ],
      },
    });
  });

  it.each([
    [9, 8, false],
    [10, 9, true],
    [10, 10, false],
    [49, 10, false],
    [50, 49, true],
    [100, 99, true],
    [101, 100, false],
    [200, 199, false],
  ])(
    "%s 件で、7 日より前に %s 件なら、出すかは %s",
    (count, previous, isShown) => {
      expect(
        find(kind, { memoLabels: [label("日常", count, previous)] }) !==
          undefined,
      ).toBe(isShown);
    },
  );

  it("いくつもあれば、区切りの大きいもの、件数の多いものの順に 1 つを選ぶ", () => {
    const text = (...memoLabels: HighlightMemoLabel[]) =>
      find(kind, { memoLabels })?.text;

    expect(text(label("病院", 49, 9), label("日常", 50, 49))).toBe(
      "「日常」のメモが、50件になりました。",
    );
    expect(text(label("病院", 10, 9), label("日常", 13, 9))).toBe(
      "「日常」のメモが、13件になりました。",
    );
  });

  it("上から 3 つに入らないラベルは、3 つ目の代わりに並べる", () => {
    expect(
      itemsOf([
        label("日常", 200),
        label("病院", 150),
        label("あそび", 120),
        label("おるすばん", 10, 9),
      ]),
    ).toEqual([
      ["日常", "200件"],
      ["病院", "150件"],
      ["おるすばん", "10件", "強調"],
    ]);
  });

  it("ラベルが 1 つだけなら、比べるものがないため文だけにする", () => {
    expect(find(kind, { memoLabels: [label("日常", 10, 9)] })?.chart).toBe(
      null,
    );
  });
});

describe("この 30 日のメモの数", () => {
  const kind = "memoRecentCount";

  it("きょうまでの 30 日のメモを、日ごとの帯と一緒に伝える。日付を残さないメモも数える", () => {
    const highlight = find(kind, {
      memos: [
        memo("2026-11-22"),
        memo("2026-11-23"),
        memo("2026-12-10", { hasDate: false }),
        memo("2026-12-22", { time: "07:00" }),
        memo("2026-12-22", { time: "08:00" }),
      ],
    });

    expect(highlight).toMatchObject({
      group: "habit",
      recordTypes: ["memo"],
      recordedAt: new Date("2026-12-22T08:00:00Z"),
      text: "この30日で、4件のメモを残しました。",
      chart: {
        type: "day",
        startLabel: "11月23日",
        endLabel: "きょう",
        markedLabel: null,
      },
    });
    const days =
      (highlight?.chart as HighlightDayChart | undefined)?.days ?? [];
    expect(days).toHaveLength(30);
    expect(
      days.filter(({ isMarked }) => isMarked).map(({ date }) => date),
    ).toEqual(["2026-11-23", "2026-12-10", "2026-12-22"]);
  });

  it("3 件に満たなければ出さない。同じ日でも、メモの数で数える", () => {
    const sameDay = ["07:00", "08:00", "09:00"].map((time) =>
      memo("2026-12-01", { time }),
    );

    expect(find(kind, { memos: sameDay.slice(1) })).toBe(undefined);
    expect(find(kind, { memos: sameDay })).toMatchObject({
      text: "この30日で、3件のメモを残しました。",
      chart: { markedLabel: "12月1日" },
    });
  });
});

describe("1 年前・2 年前のきょうのメモ", () => {
  const kind = "memoYearsAgo";
  /** はじめてのメモの記念日と重ならないよう、先に入れておくもの */
  const first = memo("2020-06-01");

  it("本文を引用し、日付とラベルを添える", () => {
    expect(
      find(kind, {
        memos: [
          first,
          memo("2025-12-22", {
            content: "こたつから出てこない。呼ぶと、しっぽだけで返事をする",
            labelNames: ["日常", "冬"],
          }),
        ],
      }),
    ).toEqual({
      kind,
      group: "milestone",
      recordTypes: ["memo"],
      recordedAt: new Date("2025-12-22T21:00:00Z"),
      text: "1年前のきょうのメモがあります。",
      chart: {
        type: "memo",
        body: "こたつから出てこない。呼ぶと、しっぽだけで返事をする",
        caption: "2025年12月22日・日常・冬",
      },
    });
  });

  it.each([
    ["2025-12-20", undefined],
    ["2025-12-21", "1年前のいまごろのメモがあります。"],
    ["2025-12-22", "1年前のきょうのメモがあります。"],
    ["2025-12-23", "1年前のいまごろのメモがあります。"],
    ["2025-12-24", undefined],
    ["2024-12-21", "2年前のいまごろのメモがあります。"],
    ["2024-12-22", "2年前のきょうのメモがあります。"],
    ["2023-12-22", undefined],
  ])("%s のメモなら「%s」", (date, text) => {
    expect(find(kind, { memos: [first, memo(date)] })?.text).toBe(text);
  });

  it("ちょうど同じ日、近い年、新しいメモの順に、1 つを選ぶ", () => {
    const memos = [
      first,
      memo("2024-12-22", { content: "2 年前のきょう" }),
      memo("2025-12-21", { content: "前の日" }),
      memo("2025-12-22", { time: "08:00", content: "朝" }),
      memo("2025-12-22", { time: "20:00", content: "夜" }),
      memo("2025-12-23", { content: "次の日" }),
    ];
    const bodyOf = (...excluded: string[]) =>
      find(kind, {
        memos: memos.filter(({ content }) => !excluded.includes(content)),
      })?.chart;

    expect(bodyOf()).toMatchObject({ body: "夜" });
    expect(bodyOf("夜")).toMatchObject({ body: "朝" });
    expect(bodyOf("夜", "朝")).toMatchObject({ body: "2 年前のきょう" });
    expect(bodyOf("夜", "朝", "2 年前のきょう")).toMatchObject({
      body: "次の日",
    });
  });

  it("日付を残さないメモは使わない", () => {
    expect(
      find(kind, { memos: [first, memo("2025-12-22", { hasDate: false })] }),
    ).toBe(undefined);
  });

  it("2 月 29 日のメモは、うるう年でない年にも伝える", () => {
    const text = (date: string, today: string) =>
      find(kind, { memos: [first, memo(date)], today })?.text;

    expect(text("2024-02-29", "2025-02-28")).toBe(
      "1年前のいまごろのメモがあります。",
    );
    expect(text("2027-02-28", "2028-02-29")).toBe(
      "1年前のきょうのメモがあります。",
    );
  });

  it("本文は 100 文字で切る", () => {
    const bodyOf = (content: string) =>
      find(kind, { memos: [first, memo("2025-12-22", { content })] })?.chart;

    expect(bodyOf("あ".repeat(100))).toMatchObject({ body: "あ".repeat(100) });
    expect(bodyOf("あ".repeat(101))).toMatchObject({
      body: `${"あ".repeat(100)}…`,
    });
  });

  it("メモリーへ移した猫には、このカードだけを出す", () => {
    const options: Options = {
      memos: [
        memo("2025-12-22", { content: "はじめてのメモ" }),
        ...["2026-12-01", "2026-12-02", "2026-12-03"].map((date) => memo(date)),
      ],
      memoLabels: [
        {
          name: "日常",
          count: 10,
          previousCount: 9,
          latestAt: new Date("2026-12-20T21:00:00Z"),
        },
      ],
    };

    expect(textsOf(options)).toEqual([
      "「日常」のメモが、10件になりました。",
      "この30日で、3件のメモを残しました。",
      "はじめてのメモから、1年がたちました。",
    ]);
    expect(textsOf({ ...options, memorialDate: "2026-12-10" })).toEqual([
      "1年前のきょうのメモがあります。",
    ]);
  });
});

describe("はじめてのメモからの年数", () => {
  const kind = "memoFirstAnniversary";

  it("いちばん古いメモを引用する", () => {
    expect(
      find(kind, {
        memos: [
          memo("2024-12-22", {
            content: "うちに来た日。段ボールの中がいちばん落ち着くみたい",
            labelNames: ["日常"],
          }),
          memo("2026-12-01"),
        ],
      }),
    ).toEqual({
      kind,
      group: "milestone",
      recordTypes: ["memo"],
      recordedAt: new Date("2024-12-22T21:00:00Z"),
      text: "はじめてのメモから、2年がたちました。",
      chart: {
        type: "memo",
        body: "うちに来た日。段ボールの中がいちばん落ち着くみたい",
        caption: "2024年12月22日・日常",
      },
    });
  });

  it.each([
    ["2024-12-28", "2025-12-27", undefined],
    ["2024-12-28", "2025-12-28", "はじめてのメモから、1年がたちました。"],
    ["2024-12-28", "2026-01-03", "はじめてのメモから、1年がたちました。"],
    ["2024-12-28", "2026-01-04", undefined],
    ["2024-12-28", "2034-12-28", "はじめてのメモから、10年がたちました。"],
    ["2024-02-29", "2025-02-28", "はじめてのメモから、1年がたちました。"],
    ["2024-12-28", "2024-12-28", undefined],
  ])("%s のメモなら、%s には「%s」", (date, today, text) => {
    expect(find(kind, { memos: [memo(date)], today })?.text).toBe(text);
  });

  it("日付を残さないメモは、作成した日から数え、作成した日だとわかるようにする", () => {
    expect(
      find(kind, {
        memos: [memo("2025-12-22", { hasDate: false, labelNames: ["日常"] })],
      }),
    ).toMatchObject({
      text: "はじめてのメモから、1年がたちました。",
      chart: { caption: "2025年12月22日に作成・日常" },
    });
  });

  it("「1 年前のきょう」では、同じメモを引用しない", () => {
    const first = memo("2025-12-22", { time: "20:00" });

    expect(textsOf({ memos: [first] })).toEqual([
      "はじめてのメモから、1年がたちました。",
    ]);
    // 記念日の前の日は、「1 年前」のほうで伝える
    expect(textsOf({ memos: [first], today: "2026-12-21" })).toEqual([
      "1年前のいまごろのメモがあります。",
    ]);
    expect(
      textsOf({ memos: [first, memo("2025-12-22", { time: "21:00" })] }),
    ).toEqual([
      "1年前のきょうのメモがあります。",
      "はじめてのメモから、1年がたちました。",
    ]);
  });
});
