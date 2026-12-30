import { describe, expect, it } from "vitest";
import type { HighlightPoopRecord } from "@/domain/highlights/sources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { POOP_ALERT_HIGHLIGHTS } from "./alerts";

type PoopValues = Partial<Omit<HighlightPoopRecord, "occurredAt">>;

/** `at`（`2026-12-22T09:00`）のうんち */
const poop = (at: string, values: PoopValues = {}): HighlightPoopRecord => ({
  occurredAt: new Date(`${at}:00Z`),
  consistency: "normal",
  amount: null,
  color: null,
  hasBlood: false,
  hasForeignObject: false,
  ...values,
});

/** 2026-12-22 の `time` に見たカード。出ていなければ undefined。記録は古い順に渡す */
const find = (
  kind: string,
  poopRecords: HighlightPoopRecord[],
  time = "12:00",
  today = "2026-12-22",
) =>
  evaluateHighlightSet(POOP_ALERT_HIGHLIGHTS, {
    today,
    time,
    sources: { poopRecords },
  }).find((highlight) => highlight.kind === kind);

it("記録がなければ、何も出さない", () => {
  expect(
    evaluateHighlightSet(POOP_ALERT_HIGHLIGHTS, { today: "2026-12-22" }),
  ).toEqual([]);
});

describe("最後のうんちから", () => {
  const kind = "poopElapsed";
  // 18 時間ごと
  const RECORDS = [
    poop("2026-12-19T00:00"),
    poop("2026-12-19T18:00"),
    poop("2026-12-20T12:00"),
  ];

  it("ふだんの間隔の 2 倍がたったときから、いまとふだんを比べて出す", () => {
    expect(find(kind, RECORDS, "23:59", "2026-12-21")).toBe(undefined);
    expect(find(kind, RECORDS, "00:00")?.text).toBe(
      "最後のうんちから、1日たちました。",
    );
    expect(find(kind, RECORDS)).toEqual({
      kind,
      group: "attention",
      recordTypes: ["poop"],
      recordedAt: new Date("2026-12-20T12:00:00Z"),
      text: "最後のうんちから、2日たちました。",
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              {
                label: "いま",
                value: 48,
                valueText: "48時間",
                isEmphasized: true,
              },
              {
                label: "ふだん",
                value: 18,
                valueText: "18時間",
                isEmphasized: false,
              },
            ],
          },
        ],
        note: null,
      },
    });
  });

  it("ふだんの間隔が短くても、1 日に満たないうちは出さない", () => {
    // 6 時間ごと
    const records = [
      poop("2026-12-21T00:00"),
      poop("2026-12-21T06:00"),
      poop("2026-12-21T12:00"),
    ];

    expect(find(kind, records, "11:59")).toBe(undefined);
    expect(find(kind, records, "12:00")?.text).toBe(
      "最後のうんちから、1日たちました。",
    );
  });

  it("1 日に何度も記録した日があっても、ふだんの間隔は 30 日の平均で決める", () => {
    const records = [
      ...Array.from({ length: 10 }, (_, index) =>
        poop(`2026-12-${11 + index}T08:00`),
      ),
      ...["09:00", "10:00", "11:00", "12:00", "13:00"].map((time) =>
        poop(`2026-12-20T${time}`),
      ),
    ];

    // (24 時間 × 9 + 5 時間) ÷ 14
    expect(find(kind, records, "20:33", "2026-12-21")).toBe(undefined);
    expect(find(kind, records, "20:35", "2026-12-21")?.chart).toMatchObject({
      groups: [{ bars: [{ valueText: "31時間" }, { valueText: "16時間" }] }],
    });
  });

  it("条件を満たしてから 7 日たったら出さない", () => {
    // 2 倍の 36 時間がたつのは、12 月 22 日の 0 時
    expect(find(kind, RECORDS, "23:59", "2026-12-28")?.text).toBe(
      "最後のうんちから、8日たちました。",
    );
    expect(find(kind, RECORDS, "00:00", "2026-12-29")).toBe(undefined);
  });

  it("記録が 3 回に満たないときと、間隔が 1 時間に満たないときは、ふだんがわからないため出さない", () => {
    expect(find(kind, RECORDS.slice(1))).toBe(undefined);
    expect(
      find(kind, [
        poop("2026-12-20T12:00"),
        poop("2026-12-20T12:10"),
        poop("2026-12-20T12:20"),
      ]),
    ).toBe(undefined);
  });

  it("これからの時刻で記録したものがあれば出さない", () => {
    expect(find(kind, [...RECORDS, poop("2026-12-22T12:01")])).toBe(undefined);
  });
});

describe.each([
  ["poopBlood", "血", { hasBlood: true }],
  ["poopForeignObject", "異物", { hasForeignObject: true }],
])("%s", (kind, name, mixed) => {
  it("混じっていた日に印を付け、1 日だけなら日付を添える", () => {
    const highlight = find(kind, [
      poop("2026-12-14T08:00", mixed),
      poop("2026-12-21T08:00"),
    ]);

    expect(highlight).toMatchObject({
      group: "attention",
      recordedAt: new Date("2026-12-14T08:00:00Z"),
      text: `${name}が混じったうんちが、この30日で1回ありました。`,
      chart: {
        type: "day",
        startLabel: "11月23日",
        endLabel: "きょう",
        markedLabel: "12月14日",
      },
    });
    const chart = highlight?.chart;
    const days = chart?.type === "day" ? chart.days : [];
    expect(days).toHaveLength(30);
    expect(days.filter(({ isMarked }) => isMarked)).toEqual([
      { date: "2026-12-14", isMarked: true },
    ]);
  });

  it("同じ日に 2 回あれば 2 回と数え、2 日以上あれば日付を添えない", () => {
    const sameDay = [
      poop("2026-12-22T08:00", mixed),
      poop("2026-12-22T09:00", mixed),
    ];

    expect(find(kind, sameDay)).toMatchObject({
      text: `${name}が混じったうんちが、この30日で2回ありました。`,
      chart: { markedLabel: "12月22日" },
    });
    expect(
      find(kind, [poop("2026-11-23T08:00", mixed), ...sameDay]),
    ).toMatchObject({
      recordedAt: new Date("2026-12-22T09:00:00Z"),
      text: `${name}が混じったうんちが、この30日で3回ありました。`,
      chart: { markedLabel: null },
    });
  });

  it("混じっていた記録がなければ出さない", () => {
    expect(find(kind, [poop("2026-12-14T08:00")])).toBe(undefined);
  });
});

describe("いつもと違う色", () => {
  const kind = "poopUnusualColor";
  /** 1 日に 1 回ずつ、`colors` の順に記録する */
  const findColor = (...colors: (string | null)[]) =>
    find(
      kind,
      colors.map((color, index) =>
        poop(`2026-12-${String(index + 1).padStart(2, "0")}T08:00`, { color }),
      ),
    );

  it("いちばん多い色と、違う色の回数を並べる。色のない記録は数えない", () => {
    expect(
      findColor("茶色", "黒", "茶色", " 茶色　", "赤", "黒", "茶色", null, " "),
    ).toMatchObject({
      group: "attention",
      recordedAt: new Date("2026-12-06T08:00:00Z"),
      text: "いつもと違う色の記録が、3回ありました。",
      chart: {
        type: "share",
        segments: [
          { label: "茶色", value: 4, valueText: "4回", isEmphasized: false },
          { label: "黒", value: 2, valueText: "2回", isEmphasized: true },
          { label: "赤", value: 1, valueText: "1回", isEmphasized: true },
        ],
      },
    });
  });

  it("いちばん多い色が半分より多くなければ、いつもの色がわからないため出さない", () => {
    expect(findColor("茶色", "茶色", "黒", "赤")).toBe(undefined);
    expect(findColor("茶色", "茶色", "黒")?.text).toBe(
      "いつもと違う色の記録が、1回ありました。",
    );
  });

  it("色の記録がないときと、1 色だけのときは出さない", () => {
    expect(findColor(null, null)).toBe(undefined);
    expect(findColor("茶色", "茶色", "茶色")).toBe(undefined);
  });
});
