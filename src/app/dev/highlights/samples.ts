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
];
