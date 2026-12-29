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
];
