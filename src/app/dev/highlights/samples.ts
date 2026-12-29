import type { HighlightCardFieldsFragment } from "@/presentation/highlights/highlights.generated";

type Highlight = HighlightCardFieldsFragment;

export type HighlightSampleSection = {
  title: string;
  highlights: Highlight[];
};

/** 見た目に関わらない項目（種類・まとまり）を省いて、カードを作る */
function sample(
  recordTypes: Highlight["recordTypes"],
  text: string,
  chart: Highlight["chart"] = null,
): Highlight {
  return { kind: text, group: "HABIT", recordTypes, text, chart };
}

const value = (label: string, value: number, unit: string) => ({
  label,
  value,
  valueText: `${value.toLocaleString("ja-JP")}${unit}`,
  isEmphasized: false,
});

const emphasized = (...args: Parameters<typeof value>) => ({
  ...value(...args),
  isEmphasized: true,
});

/** 名前と値の組から、縦棒を作る。強調するのは `emphasizedLabel` の棒だけ */
function columns(
  values: Record<string, number | null>,
  emphasizedLabel: string,
  unit: string,
) {
  return Object.entries(values).map(([label, value]) => ({
    label,
    value,
    valueText:
      value === null ? null : `${value.toLocaleString("ja-JP")}${unit}`,
    isEmphasized: label === emphasizedLabel,
  }));
}

const months = (values: (number | null)[]) =>
  Object.fromEntries(values.map((value, index) => [`${index + 1}月`, value]));

/** `from` から `count` 日分の日付を並べ、`marked` 番目（0 から数える）の日に印を付ける */
function days(from: string, count: number, marked: number[]) {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(from);
    date.setUTCDate(date.getUTCDate() + index);
    return {
      date: date.toISOString().slice(0, 10),
      isMarked: marked.includes(index),
    };
  });
}

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index);

const points = (values: Record<string, number>, digits = 2) =>
  Object.entries(values).map(([date, value]) => ({
    date,
    value,
    valueText: value.toFixed(digits),
  }));

/** デザイン（#932 の PDF）と同じ値の見本と、長い文字・0 のような端の値の見本 */
export const HIGHLIGHT_SAMPLE_SECTIONS: HighlightSampleSection[] = [
  {
    title: "文だけ",
    highlights: [
      sample(["BIRTHDAY"], "きょうは誕生日です。4歳になりました。"),
      sample(["RECORD_COUNT"], "こむぎの記録が、1,000件になりました。"),
      sample(["MEMORIAL"], "いっしょにいた日は、1,073日です。"),
      sample(["FAMILY"], "この30日は、家族2人で68件の記録をつけました。"),
      sample(
        ["CLEANING"],
        "「おしっこシート」は、まだ掃除の記録がありません。",
      ),
      sample(
        ["FEEDING", "POOP"],
        "「スーパープレミアム グレインフリー 室内猫用 チキン＆サーモン 大容量パック」を始めて5日です。",
      ),
    ],
  },
  {
    title: "比較の横棒",
    highlights: [
      sample(["FEEDING"], "カロリーが、先週より1日16kcal少なめです。", {
        __typename: "HighlightComparisonChart",
        groups: [
          {
            title: null,
            bars: [
              emphasized("この7日", 220, "kcal"),
              value("前の7日", 236, "kcal"),
            ],
          },
        ],
        note: "食べた量は58g（前の7日は62g）",
      }),
      sample(["FEEDING"], "食べた量は同じで、カロリーが1日25kcal少なめです。", {
        __typename: "HighlightComparisonChart",
        groups: [
          {
            title: "カロリー（1日）",
            bars: [
              emphasized("この7日", 195, "kcal"),
              value("前の7日", 220, "kcal"),
            ],
          },
          {
            title: "食べた量（1日）",
            bars: [emphasized("この7日", 58, "g"), value("前の7日", 58, "g")],
          },
        ],
        note: null,
      }),
      sample(["EXPENSE"], "「病院」の支出が、先月より123,980円増えました。", {
        __typename: "HighlightComparisonChart",
        groups: [
          {
            title: null,
            bars: [emphasized("12月", 123980, "円"), value("11月", 0, "円")],
          },
        ],
        note: null,
      }),
    ],
  },
  {
    title: "割合の帯",
    highlights: [
      sample(["FEEDING"], "カロリーの9割が、ドライフードです。", {
        __typename: "HighlightShareChart",
        segments: [
          emphasized("ドライ", 90, "%"),
          value("ウェット", 7, "%"),
          value("スープ", 3, "%"),
        ],
      }),
      sample(["POOP"], "「柔らかい」「液体」が、3回続きました。", {
        __typename: "HighlightShareChart",
        segments: [
          value("ふつう", 6, "回"),
          emphasized("柔らかい", 2, "回"),
          emphasized("液体", 1, "回"),
        ],
      }),
      sample(["POOP"], "いつもと違う色の記録が、1回ありました。", {
        __typename: "HighlightShareChart",
        segments: [
          value("茶色", 370, "回"),
          emphasized("黒", 1, "回"),
          value("赤", 0, "回"),
        ],
      }),
    ],
  },
  {
    title: "順位の横棒",
    highlights: [
      sample(
        ["FEEDING"],
        "カロリーがいちばん多いのは「ドライフード チキン味」です。",
        {
          __typename: "HighlightRankingChart",
          items: [
            emphasized("ドライフード チキン味", 198, "kcal"),
            value("ウェットフード まぐろ味", 16, "kcal"),
            value("スープ ささみ味", 6, "kcal"),
          ],
        },
      ),
      sample(["HOSPITAL_VISIT"], "ことしの通院の費用は、113,880円です。", {
        __typename: "HighlightRankingChart",
        items: [
          emphasized(
            "4月18日・混合ワクチンの接種と健康診断、血液検査、尿検査、レントゲン検査、歯の相談、爪切り、耳の掃除",
            105500,
            "円",
          ),
          value("10月5日・下痢の診察", 4400, "円"),
          value("12月15日・涙目の診察", 3980, "円"),
        ],
      }),
    ],
  },
  {
    title: "項目の一覧",
    highlights: [
      sample(["CLEANING"], "「給水器」の掃除が、予定日を3日過ぎています。", {
        __typename: "HighlightListChart",
        items: [
          { label: "給水器", valueText: "3日前", isEmphasized: true },
          { label: "猫砂", valueText: "あと1日", isEmphasized: false },
          {
            label:
              "リビングの窓ぎわに置いている、いちばん大きなキャットタワーのハンモックとクッション",
            valueText: "あと3日",
            isEmphasized: false,
          },
        ],
      }),
      sample(
        ["HOSPITAL_VISIT", "VOMIT"],
        "通院のあと、嘔吐の記録はありません。",
        {
          __typename: "HighlightListChart",
          items: [
            { label: "通院の前の14日", valueText: "3回", isEmphasized: false },
            { label: "通院のあとの14日", valueText: "0回", isEmphasized: true },
          ],
        },
      ),
    ],
  },
  {
    title: "回数の四角",
    highlights: [
      sample(["FEEDING"], "14回のうち13回が、ごはんの時間どおりでした。", {
        __typename: "HighlightCountChart",
        filledCount: 13,
        outlinedCount: 1,
        note: "塗りは時間どおり 13回、枠はそれ以外 1回",
      }),
      sample(["MEDICATION_DOSE"], "「整腸剤」を14日間、最後まであげました。", {
        __typename: "HighlightCountChart",
        filledCount: 28,
        outlinedCount: 0,
        note: "あげた 28回",
      }),
    ],
  },
  {
    title: "BCS の段階",
    highlights: [
      sample(
        ["WEIGHT"],
        "BCSが、3（理想体重）から4（やや肥満）になりました。",
        {
          __typename: "HighlightBcsChart",
          score: 4,
          previousScore: 3,
          note: "点線が前回（3）、塗りが今回（4）",
        },
      ),
      sample(["WEIGHT"], "BCSは、この半年ずっと3（理想体重）です。", {
        __typename: "HighlightBcsChart",
        score: 3,
        previousScore: null,
        note: "塗りが、この半年の記録",
      }),
    ],
  },
  {
    title: "メモの引用",
    highlights: [
      sample(["MEMO"], "1年前のきょうのメモがあります。", {
        __typename: "HighlightMemoChart",
        body: "こたつから出てこない。呼ぶと、しっぽだけで返事をする",
        caption: "2025年12月22日・日常",
      }),
      sample(["MEMO"], "はじめてのメモから、2年がたちました。", {
        __typename: "HighlightMemoChart",
        body: "うちに来た日。\n\n段ボールの中がいちばん落ち着くみたい。夜になってから少しずつ部屋の中を歩きはじめて、ごはんも完食。トイレの場所もすぐに覚えてくれた。あしたは病院で健康診断をしてもらう予定。",
        caption: "2024年12月22日・日常・おるすばん・病院・はじめて",
      }),
    ],
  },
  {
    title: "縦棒",
    highlights: [
      sample(
        ["FEEDING"],
        "きのうのカロリーは144kcalで、いつもより76kcal少なめでした。",
        {
          __typename: "HighlightColumnChart",
          columns: columns(
            { 火: 221, 水: 226, 木: 215, 金: 219, 土: 214, 日: 220, 月: 144 },
            "月",
            "",
          ),
          average: 219,
          note: "食べた量は38g（いつもは58g）",
        },
      ),
      sample(["FEEDING"], "カロリーが、3週続けて減っています。", {
        __typename: "HighlightColumnChart",
        columns: columns(
          { "3週前": 246, "2週前": 238, 先週: 229, 今週: 220 },
          "今週",
          "kcal",
        ),
        average: null,
        note: null,
      }),
      sample(["SHAMPOO"], "ことしは3回シャンプーしました。", {
        __typename: "HighlightColumnChart",
        columns: columns(
          months([0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1, null]),
          "11月",
          "回",
        ),
        average: null,
        note: null,
      }),
      sample(["EXPENSE"], "この1年は、1月の支出がいちばん多めでした。", {
        __typename: "HighlightColumnChart",
        columns: columns(
          months([
            124000, 6200, 8100, 10400, 5400, 6000, 4700, 6300, 7300, 8300, 6200,
            3980,
          ]),
          "1月",
          "円",
        ),
        average: null,
        note: null,
      }),
      sample(["FEEDING"], "残した量は、1日平均3gです。", {
        __typename: "HighlightColumnChart",
        columns: columns(
          { 火: 3, 水: 0, 木: 2, 金: 4, 土: 6, 日: 5, 月: 1 },
          "月",
          "",
        ),
        average: 3,
        note: null,
      }),
    ],
  },
  {
    title: "日ごとの帯",
    highlights: [
      sample(["BRUSHING"], "毛玉が、この30日で3回ありました。", {
        __typename: "HighlightDayChart",
        days: days("2026-11-23", 30, [8, 17, 24]),
        startLabel: "11月23日",
        endLabel: "きょう",
        markedLabel: null,
      }),
      sample(["POOP"], "血が混じったうんちが、この30日で1回ありました。", {
        __typename: "HighlightDayChart",
        days: days("2026-11-23", 30, [21]),
        startLabel: "11月23日",
        endLabel: "きょう",
        markedLabel: "12月14日",
      }),
      sample(["VOMIT"], "異物が混じった嘔吐が、この30日で1回ありました。", {
        __typename: "HighlightDayChart",
        days: days("2026-11-23", 30, [1]),
        startLabel: "11月23日",
        endLabel: "きょう",
        markedLabel: "11月24日",
      }),
      sample(["SYMPTOM"], "「涙目」が、継続中のまま12日たちました。", {
        __typename: "HighlightDayChart",
        days: days("2026-11-23", 30, range(17, 29)),
        startLabel: "11月23日",
        endLabel: "きょう",
        markedLabel: "12月10日から",
      }),
      sample(["SYMPTOM"], "「下痢」は、6日で解消しました。", {
        __typename: "HighlightDayChart",
        days: days("2026-10-01", 14, range(3, 9)),
        startLabel: "10月1日",
        endLabel: "10月14日",
        markedLabel: "10月4日から10日",
      }),
      sample(["RECORD_STREAK"], "100日続けて、記録しています。", {
        __typename: "HighlightDayChart",
        days: days("2026-09-14", 100, range(0, 99)),
        startLabel: "9月14日",
        endLabel: "きょう",
        markedLabel: null,
      }),
      sample(["RECORD_STREAK"], "365日続けて、記録しています。", {
        __typename: "HighlightDayChart",
        days: days("2025-12-23", 365, range(0, 364)),
        startLabel: "2025年12月23日",
        endLabel: "きょう",
        markedLabel: null,
      }),
    ],
  },
  {
    title: "曜日の丸",
    highlights: [
      sample(["VOMIT"], "この7日で3回ありました。", {
        __typename: "HighlightWeekdayChart",
        days: days("2026-12-16", 7, [1, 4, 6]),
        mark: "FILL",
      }),
      sample(["BRUSHING"], "この7日で2回ブラッシングしました。", {
        __typename: "HighlightWeekdayChart",
        days: days("2026-12-16", 7, [1, 4]),
        mark: "CHECK",
      }),
      sample(
        ["MEDICATION_DOSE"],
        "「飲ませられなかった」が、この7日で2回ありました。",
        {
          __typename: "HighlightWeekdayChart",
          days: days("2026-12-16", 7, [2, 5]),
          mark: "CROSS",
        },
      ),
    ],
  },
  {
    title: "進み具合の線",
    highlights: [
      sample(["SHAMPOO"], "前回のシャンプーから、44日たちました。", {
        __typename: "HighlightProgressChart",
        startLabel: "11月8日",
        currentLabel: "きょう",
        endLabel: "いつも 70日",
        progress: 44 / 70,
      }),
      sample(["BIRTHDAY"], "誕生日まで、あと14日です。", {
        __typename: "HighlightProgressChart",
        startLabel: "3歳",
        currentLabel: "きょう",
        endLabel: "10月12日 4歳",
        progress: 351 / 365,
      }),
      sample(["HOSPITAL_VISIT"], "次の通院は1月12日、あと21日です。", {
        __typename: "HighlightProgressChart",
        startLabel: "12月15日",
        currentLabel: "きょう",
        endLabel: "1月12日 10:30",
        progress: 7 / 28,
      }),
      sample(["ADOPTION"], "お迎えから、きょうで100日です。", {
        __typename: "HighlightProgressChart",
        startLabel: "9月14日",
        currentLabel: "きょう",
        endLabel: "100日",
        progress: 1,
      }),
    ],
  },
  {
    title: "時刻の線",
    highlights: [
      sample(["FEEDING"], "朝7時ごろと、夜7時ごろに食べています。", {
        __typename: "HighlightTimeChart",
        times: ["06:50", "07:00", "07:10", "18:55", "19:00", "19:05"],
      }),
      sample(["POOP"], "夜11時から1時ごろが多めです。", {
        __typename: "HighlightTimeChart",
        times: ["00:00", "00:40", "09:15", "23:10", "23:59"],
      }),
    ],
  },
  {
    title: "折れ線",
    highlights: [
      sample(["WEIGHT"], "この1ヶ月で0.25kg減りました。", {
        __typename: "HighlightLineChart",
        lines: [
          {
            title: null,
            points: points({
              "2026-11-22": 4.45,
              "2026-12-02": 4.42,
              "2026-12-22": 4.2,
            }),
            startLabel: "11月22日",
            endLabel: "きょう",
            band: null,
          },
        ],
      }),
      sample(["WEIGHT"], "この3ヶ月は、4.1〜4.2kgのあいだです。", {
        __typename: "HighlightLineChart",
        lines: [
          {
            title: null,
            points: points({
              "2026-10-01": 4.12,
              "2026-11-15": 4.17,
              "2026-12-20": 4.2,
            }),
            startLabel: "10月",
            endLabel: "12月",
            band: { min: 4.1, max: 4.2 },
          },
        ],
      }),
      sample(
        ["FEEDING", "WEIGHT"],
        "カロリーはほぼ同じで、体重が0.1kg減りました。",
        {
          __typename: "HighlightLineChart",
          lines: [
            {
              title: "カロリー（1日）",
              points: points(
                {
                  "2026-11-22": 220,
                  "2026-12-02": 222,
                  "2026-12-12": 220,
                  "2026-12-22": 220,
                },
                0,
              ).map((point) => ({
                ...point,
                valueText: `${point.valueText}kcal`,
              })),
              startLabel: "11月",
              endLabel: "12月",
              band: null,
            },
            {
              title: "体重",
              points: points({
                "2026-11-22": 4.3,
                "2026-12-02": 4.27,
                "2026-12-12": 4.23,
                "2026-12-22": 4.2,
              }),
              startLabel: "11月",
              endLabel: "12月",
              band: null,
            },
          ],
        },
      ),
      sample(["WEIGHT"], "はじめの週に0.6kg増え、そのあとは同じくらいです。", {
        __typename: "HighlightLineChart",
        lines: [
          {
            title: null,
            points: points({
              "2026-06-22": 3.6,
              "2026-06-29": 4.2,
              "2026-12-22": 4.18,
            }),
            startLabel: null,
            endLabel: null,
            band: null,
          },
        ],
      }),
    ],
  },
];
