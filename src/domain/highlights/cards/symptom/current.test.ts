import { describe, expect, it } from "vitest";
import type {
  HighlightColumnChart,
  HighlightDayChart,
  HighlightListChart,
} from "@/domain/highlights/charts";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { symptomSources } from "@/testing/highlights/symptomSources";
import { SYMPTOM_CURRENT_HIGHLIGHTS } from "./current";

const TODAY = "2026-12-22";

type Fixtures = Parameters<typeof symptomSources>;

const evaluate = (...fixtures: Fixtures) =>
  evaluateHighlightSet(SYMPTOM_CURRENT_HIGHLIGHTS, {
    today: TODAY,
    sources: symptomSources(...fixtures),
  });

/** 指定した種類のカード。出ていなければ undefined */
const find = (kind: string, ...fixtures: Fixtures) =>
  evaluate(...fixtures).find((highlight) => highlight.kind === kind);

it("記録がなければ、何も出さない", () => {
  expect(evaluate()).toEqual([]);
});

describe("解消していない症状が 1 つある", () => {
  const kind = "symptomUnresolved";

  it("継続中なら、発症した日からの日数を、きょうまでの 30 日の帯で伝える", () => {
    const highlight = find(kind, {
      onset: "2026-12-10",
      changes: [["2026-12-12", "ongoing"]],
    });

    expect(highlight).toEqual({
      kind,
      group: "attention",
      recordTypes: ["symptom"],
      recordedAt: new Date("2026-12-10T09:00:00Z"),
      hides: [{ kind: "symptomStatusChanged", topic: "涙目" }],
      text: "「涙目」が、継続中のまま12日たちました。",
      chart: {
        type: "day",
        days: expect.any(Array),
        startLabel: "11月23日",
        endLabel: "きょう",
        markedLabel: "12月10日から",
      },
    });
    const chart = highlight?.chart as HighlightDayChart;
    expect(chart.days).toHaveLength(30);
    expect(chart.days.filter(({ isMarked }) => isMarked)).toHaveLength(13);
    expect(chart.days[16]).toEqual({ date: "2026-12-09", isMarked: false });
    expect(chart.days[17]).toEqual({ date: "2026-12-10", isMarked: true });
  });

  it("発症した日には出さず、次の日から出す", () => {
    expect(find(kind, { onset: TODAY })).toBe(undefined);
    expect(find(kind, { onset: "2026-12-21" })?.text).toBe(
      "「涙目」が、継続中のまま1日たちました。",
    );
  });

  it("改善・改善から戻ったものは、「継続中のまま」と書かずに、今の状態を伝える", () => {
    expect(
      find(kind, {
        onset: "2026-12-10",
        changes: [
          ["2026-12-10", "ongoing"],
          ["2026-12-21", "improving"],
        ],
      })?.text,
    ).toBe("「涙目」が始まってから、12日たちました。いまは「改善」です。");
    expect(
      find(kind, {
        onset: "2026-12-10",
        changes: [
          ["2026-12-10", "ongoing"],
          ["2026-12-15", "improving"],
          ["2026-12-21", "ongoing"],
        ],
      })?.text,
    ).toBe("「涙目」が始まってから、12日たちました。いまは「継続中」です。");
  });

  it("同じ日のうちに戻したものは、変わらなかったとみなす", () => {
    expect(
      find(kind, {
        onset: "2026-12-10",
        changes: [
          ["2026-12-10", "ongoing"],
          ["2026-12-21", "resolved"],
          ["2026-12-21", "ongoing"],
        ],
      })?.text,
    ).toBe("「涙目」が、継続中のまま12日たちました。");
  });

  it("いったん解消したものは、また始まった日から数える", () => {
    const highlight = find(kind, {
      onset: "2026-10-01",
      changes: [
        ["2026-10-01", "ongoing"],
        ["2026-10-05", "resolved"],
        ["2026-12-17", "ongoing"],
      ],
    });

    expect(highlight?.text).toBe(
      "「涙目」が始まってから、5日たちました。いまは「継続中」です。",
    );
    expect(highlight?.chart).toMatchObject({ markedLabel: "12月17日から" });
  });

  it("状態を残し始める前からある症状も、発症した日から数える", () => {
    expect(
      find(kind, { onset: "2026-12-10", oldStatus: "ongoing" })?.text,
    ).toBe("「涙目」が、継続中のまま12日たちました。");
    expect(
      find(kind, { onset: "2026-12-10", oldStatus: "improving" })?.text,
    ).toBe("「涙目」が始まってから、12日たちました。いまは「改善」です。");
  });

  it("30 日より前からなら帯を発症した日から並べ、1 年たったら文だけにする", () => {
    const chartFrom = (onset: string) => {
      const highlight = find(kind, { onset });
      expect(highlight).toBeDefined();
      return highlight?.chart as HighlightDayChart | null;
    };

    expect(chartFrom("2026-11-23")?.days).toHaveLength(30);
    const chart = chartFrom("2026-11-22");
    expect(chart?.days).toHaveLength(31);
    expect(chart?.days.every(({ isMarked }) => isMarked)).toBe(true);
    expect(chart?.startLabel).toBe("11月22日");
    expect(chartFrom("2025-12-23")?.days).toHaveLength(365);
    expect(chartFrom("2025-12-22")).toBe(null);
  });

  it("解消した症状では出さない", () => {
    expect(find(kind, { onset: "2026-12-10", oldStatus: "resolved" })).toBe(
      undefined,
    );
  });
});

describe("解消していない症状が 2 つ以上ある", () => {
  const kind = "symptomMultipleUnresolved";

  it("長く続いている順に並べ、1 つのときのカードは出さない", () => {
    expect(
      evaluate(
        { name: "くしゃみ", onset: "2026-12-19" },
        { name: "涙目", onset: "2026-12-10" },
        { name: "下痢", onset: "2026-12-01", oldStatus: "resolved" },
      ),
    ).toEqual([
      {
        kind,
        group: "attention",
        recordTypes: ["symptom"],
        recordedAt: new Date("2026-12-19T09:00:00Z"),
        text: "継続中の症状が2件あります。",
        chart: {
          type: "list",
          items: [
            { label: "涙目", valueText: "12日", isEmphasized: true },
            { label: "くしゃみ", valueText: "3日", isEmphasized: true },
          ],
        },
      },
    ]);
  });

  it("改善した症状があれば「継続中」とは書かず、継続中のものから並べる", () => {
    const highlight = find(
      kind,
      { name: "涙目", onset: "2026-12-10", oldStatus: "improving" },
      { name: "くしゃみ", onset: TODAY },
    );

    expect(highlight?.text).toBe("解消していない症状が2件あります。");
    expect(highlight?.chart).toEqual({
      type: "list",
      items: [
        { label: "くしゃみ", valueText: "きょうから", isEmphasized: true },
        { label: "涙目", valueText: "12日（改善）", isEmphasized: false },
      ],
    });
  });

  it("前後の空白だけが違う名前は 1 つにまとめ、継続中のものを、先に発症したもので表す", () => {
    const highlights = evaluate(
      { name: "涙目", onset: "2026-12-01", oldStatus: "improving" },
      { name: " 涙目 ", onset: "2026-12-10" },
      { name: "涙目　", onset: "2026-12-15" },
    );

    expect(highlights.map(({ text }) => text)).toEqual([
      "「涙目」が、継続中のまま12日たちました。",
      "「涙目」は、この1年で3回目です。",
    ]);
  });

  it("並べるのは 5 つまでにし、件数はすべてを数える", () => {
    const highlight = find(
      kind,
      ...["1", "2", "3", "4", "5", "6"].map((name) => ({
        name,
        onset: `2026-12-0${name}`,
      })),
    );

    expect(highlight?.text).toBe("継続中の症状が6件あります。");
    const chart = highlight?.chart as HighlightListChart;
    expect(chart.items.map(({ label }) => label)).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
    ]);
  });
});

describe("同じ名前の症状を、この 1 年でくり返している", () => {
  const kind = "symptomRepeated";
  const resolved = (onset: string, name = "涙目") => ({
    name,
    onset,
    oldStatus: "resolved" as const,
  });

  it("2 回目から、きょうの月までの 12 か月の回数を縦棒で伝える", () => {
    expect(find(kind, resolved("2026-12-10"))).toBe(undefined);

    const highlight = find(
      kind,
      resolved("2026-03-05"),
      resolved("2026-07-20"),
      resolved("2026-12-10"),
    );

    expect(highlight).toMatchObject({
      group: "attention",
      recordTypes: ["symptom"],
      recordedAt: new Date("2026-12-10T09:00:00Z"),
      text: "「涙目」は、この1年で3回目です。",
    });
    const chart = highlight?.chart as HighlightColumnChart;
    // 症状を記録し始める前の月は、0 回とは言えない
    expect(chart.columns.map(({ value }) => value)).toEqual([
      null,
      null,
      1,
      0,
      0,
      0,
      1,
      0,
      0,
      0,
      0,
      1,
    ]);
    expect(chart.columns.filter(({ isEmphasized }) => isEmphasized)).toEqual([
      { label: "12月", value: 1, valueText: "1回", isEmphasized: true },
    ]);
  });

  it("12 か月より前の発症は数えない", () => {
    expect(find(kind, resolved("2025-12-31"), resolved("2026-12-10"))).toBe(
      undefined,
    );
    expect(
      find(kind, resolved("2026-01-01"), resolved("2026-12-10"))?.text,
    ).toBe("「涙目」は、この1年で2回目です。");
  });

  it("いちばん新しい発症から 30 日間だけ出す", () => {
    expect(
      find(kind, resolved("2026-08-01"), resolved("2026-11-23")),
    ).toBeDefined();
    expect(find(kind, resolved("2026-08-01"), resolved("2026-11-22"))).toBe(
      undefined,
    );
  });

  it("同じ日の記録は 1 回とみなし、違う名前の症状は数えない", () => {
    expect(
      find(
        kind,
        resolved("2026-12-10"),
        resolved("2026-12-10"),
        resolved("2026-08-01", "くしゃみ"),
      ),
    ).toBe(undefined);
  });

  it("いくつもあれば回数の多いもの、同じ回数なら、最近発症したものを伝える", () => {
    const sneezes = [
      resolved("2026-05-01", "くしゃみ"),
      resolved("2026-12-15", "くしゃみ"),
    ];
    const tears = [resolved("2026-06-01"), resolved("2026-12-10")];

    expect(find(kind, ...sneezes, ...tears)?.text).toBe(
      "「くしゃみ」は、この1年で2回目です。",
    );
    expect(find(kind, ...sneezes, ...tears, resolved("2026-09-01"))?.text).toBe(
      "「涙目」は、この1年で3回目です。",
    );
  });
});
