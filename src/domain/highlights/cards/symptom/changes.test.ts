import { describe, expect, it } from "vitest";
import type { HighlightDayChart } from "@/domain/highlights/charts";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { changedAt, symptomSources } from "@/testing/highlights/symptomSources";
import { SYMPTOM_CHANGE_HIGHLIGHTS } from "./changes";

const TODAY = "2026-12-22";

type Fixtures = Parameters<typeof symptomSources>;

const evaluate = (...fixtures: Fixtures) =>
  evaluateHighlightSet(SYMPTOM_CHANGE_HIGHLIGHTS, {
    today: TODAY,
    sources: symptomSources(...fixtures),
  });

/** 指定した種類のカード。出ていなければ undefined */
const find = (kind: string, ...fixtures: Fixtures) =>
  evaluate(...fixtures).find((highlight) => highlight.kind === kind);

it("記録がなければ、何も出さない", () => {
  expect(evaluate()).toEqual([]);
});

it("状態を残し始める前からあり、その後に変わっていない症状では、何も出さない", () => {
  for (const oldStatus of ["ongoing", "improving", "resolved"] as const) {
    expect(evaluate({ onset: "2026-10-01", oldStatus })).toEqual([]);
  }
});

it("作成したときの状態と、作成した日のうちに直した状態は、変化とみなさない", () => {
  expect(
    evaluate({ onset: "2026-10-01", changes: [["2026-12-21", "resolved"]] }),
  ).toEqual([]);
  expect(
    evaluate({
      onset: "2026-10-01",
      changes: [
        ["2026-12-21", "ongoing"],
        ["2026-12-21", "resolved"],
      ],
    }),
  ).toEqual([]);
});

describe("状態が変わった", () => {
  const kind = "symptomStatusChanged";

  it("変わる前と後の状態を、始まった日と一緒に並べる", () => {
    expect(
      find(kind, {
        onset: "2026-12-10",
        changes: [
          ["2026-12-12", "ongoing"],
          ["2026-12-21", "improving"],
        ],
      }),
    ).toEqual({
      kind,
      group: "difference",
      recordTypes: ["symptom"],
      recordedAt: changedAt("2026-12-21", 1),
      topic: "涙目",
      text: "「涙目」が、「改善」になりました。",
      chart: {
        type: "list",
        items: [
          // 作成したときからの「継続中」は、発症した日からとみなす
          { label: "12月10日", valueText: "継続中", isEmphasized: false },
          { label: "12月21日", valueText: "改善", isEmphasized: true },
        ],
      },
    });
  });

  it("変わった日から 7 日間だけ出す", () => {
    const improvedOn = (day: string) =>
      find(kind, {
        onset: "2026-12-10",
        changes: [
          ["2026-12-10", "ongoing"],
          [day, "improving"],
        ],
      });

    expect(improvedOn("2026-12-16")).toBeDefined();
    expect(improvedOn("2026-12-15")).toBe(undefined);
  });

  it("同じ日のうちに元に戻したものは、変化とみなさない", () => {
    expect(
      find(kind, {
        onset: "2026-12-10",
        changes: [
          ["2026-12-10", "ongoing"],
          ["2026-12-21", "improving"],
          ["2026-12-21", "ongoing"],
        ],
      }),
    ).toBe(undefined);
  });

  it("残し始める前からある症状は、わかる状態だけを並べ、同じ日に何度も変えたものは出さない", () => {
    expect(
      find(kind, {
        onset: "2026-10-01",
        oldStatus: "ongoing",
        changes: [["2026-12-21", "improving"]],
      })?.chart,
    ).toEqual({
      type: "list",
      items: [{ label: "12月21日", valueText: "改善", isEmphasized: true }],
    });
    expect(
      find(kind, {
        onset: "2026-10-01",
        oldStatus: "improving",
        changes: [
          ["2026-12-21", "ongoing"],
          ["2026-12-21", "improving"],
        ],
      }),
    ).toBe(undefined);
  });

  it("1 年以上前の日付には、年を付ける", () => {
    const labelOf = (onset: string) =>
      find(kind, {
        onset,
        changes: [
          [onset, "ongoing"],
          ["2026-12-21", "improving"],
        ],
      })?.chart;

    expect(labelOf("2025-12-23")).toMatchObject({
      items: [{ label: "12月23日" }, {}],
    });
    expect(labelOf("2025-12-22")).toMatchObject({
      items: [{ label: "2025年12月22日" }, {}],
    });
  });

  it("いくつもあれば、いちばん新しい変化を伝える。解消までの日数を伝える症状は除く", () => {
    const highlights = evaluate(
      {
        name: "涙目",
        onset: "2026-12-10",
        changes: [
          ["2026-12-10", "ongoing"],
          ["2026-12-18", "improving"],
        ],
      },
      {
        name: "くしゃみ",
        onset: "2026-12-10",
        changes: [
          ["2026-12-10", "ongoing"],
          ["2026-12-19", "improving"],
        ],
      },
      {
        name: "下痢",
        onset: "2026-12-15",
        changes: [
          ["2026-12-15", "ongoing"],
          ["2026-12-20", "resolved"],
        ],
      },
    );

    expect(highlights.map(({ text }) => text)).toEqual([
      "「くしゃみ」が、「改善」になりました。",
      "「下痢」は、5日で解消しました。",
    ]);
  });
});

describe("何日で解消したか", () => {
  const kind = "symptomResolved";

  it("発症した日から、解消にした日までを、きょうまでの 30 日の帯で伝える", () => {
    const highlight = find(kind, {
      name: "下痢",
      onset: "2026-12-04",
      changes: [
        ["2026-12-05", "ongoing"],
        ["2026-12-07", "improving"],
        ["2026-12-10", "resolved"],
      ],
    });

    expect(highlight).toMatchObject({
      group: "difference",
      recordTypes: ["symptom"],
      recordedAt: changedAt("2026-12-10", 2),
      text: "「下痢」は、6日で解消しました。",
      chart: {
        type: "day",
        startLabel: "11月23日",
        endLabel: "きょう",
        markedLabel: "12月4日から10日",
      },
    });
    const chart = highlight?.chart as HighlightDayChart;
    expect(
      chart.days.flatMap(({ date, isMarked }) => (isMarked ? date : [])),
    ).toEqual([
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
    ]);
  });

  it("解消にした日から 14 日間だけ出す", () => {
    const resolvedOn = (day: string) =>
      find(kind, {
        onset: "2026-12-01",
        changes: [
          ["2026-12-01", "ongoing"],
          [day, "resolved"],
        ],
      });

    expect(resolvedOn("2026-12-09")?.text).toBe(
      "「涙目」は、8日で解消しました。",
    );
    expect(resolvedOn("2026-12-08")).toBe(undefined);
  });

  it("残し始める前からある症状も、その後に解消にすれば、発症した日から数える", () => {
    expect(
      find(kind, {
        onset: "2026-12-01",
        oldStatus: "ongoing",
        changes: [["2026-12-21", "resolved"]],
      })?.text,
    ).toBe("「涙目」は、20日で解消しました。");
  });

  it("残し始める前に解消していた症状は、同じ日に状態を変えて戻しても出さない", () => {
    expect(
      evaluate({
        onset: "2026-10-01",
        oldStatus: "resolved",
        changes: [
          ["2026-12-21", "ongoing"],
          ["2026-12-21", "resolved"],
        ],
      }),
    ).toEqual([]);
  });

  it("残し始める前に解消していたかもしれない症状は、日数を伝えず、解消になったことだけを伝える", () => {
    const highlights = evaluate({
      onset: "2026-10-01",
      oldStatus: "resolved",
      changes: [
        ["2026-12-18", "ongoing"],
        ["2026-12-21", "resolved"],
      ],
    });

    expect(highlights).toMatchObject([
      {
        kind: "symptomStatusChanged",
        text: "「涙目」が、「解消」になりました。",
        chart: {
          items: [
            { label: "12月18日", valueText: "継続中" },
            { label: "12月21日", valueText: "解消" },
          ],
        },
      },
    ]);
  });

  it("いったん解消した症状は、また始まった日から数える", () => {
    const highlight = find(kind, {
      onset: "2026-10-01",
      changes: [
        ["2026-10-01", "ongoing"],
        ["2026-10-05", "resolved"],
        ["2026-12-18", "ongoing"],
        ["2026-12-21", "resolved"],
      ],
    });

    expect(highlight?.text).toBe("「涙目」は、3日で解消しました。");
    expect(highlight?.chart).toMatchObject({
      markedLabel: "12月18日から21日",
    });
  });

  it("解消にした日が発症した日より後でなければ出さない", () => {
    expect(
      find(kind, {
        onset: "2026-12-21",
        oldStatus: "ongoing",
        changes: [["2026-12-21", "resolved"]],
      }),
    ).toBe(undefined);
  });
});

describe("すべての症状が解消してから、しばらくたっている", () => {
  const kind = "symptomFree";
  /** `onset` に発症し、`day` に解消にした症状 */
  const resolvedOn = (day: string, onset = "2026-10-01") => ({
    onset,
    changes: [
      [onset, "ongoing"],
      [day, "resolved"],
    ] satisfies Fixtures[0]["changes"],
  });

  it("最後に解消した症状から数え、30 日たったら文だけで伝える", () => {
    expect(
      find(kind, resolvedOn("2026-10-10"), resolvedOn("2026-10-08")),
    ).toEqual({
      kind,
      group: "habit",
      recordTypes: ["symptom"],
      recordedAt: changedAt("2026-10-10", 1),
      text: "最後の症状が解消してから、73日たちました。",
      chart: null,
    });
    expect(find(kind, resolvedOn("2026-11-22"))?.text).toBe(
      "最後の症状が解消してから、30日たちました。",
    );
    expect(find(kind, resolvedOn("2026-11-23"))).toBe(undefined);
  });

  it("解消していない症状があれば出さない", () => {
    for (const oldStatus of ["ongoing", "improving"] as const) {
      expect(
        find(kind, resolvedOn("2026-10-10"), {
          onset: "2026-09-01",
          oldStatus,
        }),
      ).toBe(undefined);
    }
  });

  it("残し始める前に解消した症状は、残した変化より前のものとみなす", () => {
    expect(
      find(kind, resolvedOn("2026-10-10"), {
        onset: "2026-09-01",
        oldStatus: "resolved",
      }),
    ).toBeDefined();
  });

  it("最後の症状を、解消した後に記録していれば、いつ解消したかわからないため出さない", () => {
    const recordedAfter = (day: string) =>
      find(kind, resolvedOn("2026-10-10"), {
        onset: "2026-10-05",
        changes: [[day, "resolved"]],
      });

    expect(recordedAfter("2026-10-09")).toBeDefined();
    expect(recordedAfter("2026-10-20")).toBe(undefined);
  });

  it("解消した後、1 日だけまた始まった症状は、その日から数える", () => {
    expect(
      find(kind, {
        onset: "2026-10-01",
        changes: [
          ["2026-10-01", "ongoing"],
          ["2026-10-05", "resolved"],
          ["2026-11-20", "ongoing"],
          ["2026-11-20", "resolved"],
        ],
      })?.text,
    ).toBe("最後の症状が解消してから、32日たちました。");
  });
});
