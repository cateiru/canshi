import {
  HIGHLIGHT_WEEKDAY_MARKS,
  type HighlightBcsChart,
  type HighlightChart,
  type HighlightChartDay,
  type HighlightChartType,
  type HighlightChartValue,
  type HighlightColumnChart,
  type HighlightComparisonChart,
  type HighlightCountChart,
  type HighlightDayChart,
  type HighlightLineChart,
  type HighlightListChart,
  type HighlightMemoChart,
  type HighlightProgressChart,
  type HighlightRankingChart,
  type HighlightShareChart,
  type HighlightTimeChart,
  type HighlightWeekdayChart,
} from "@/domain/highlights/charts";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/presentation/graphql/builder";
import { graphqlEnumValues } from "@/presentation/graphql/enumValues";

/*
 * ハイライトのカードに描くグラフの型。値の意味は `src/domain/highlights/charts.ts` にある。
 *
 * 画面は、どの型も 1 つのクエリで並べて読む。型の違う同じ名前の項目があると別名が要るため、同じ名前の項目は、
 * null になるかも含めて同じ型にする（補足の `note` は、いつもある型でも null になりうるものとして返す）
 */

const comparisonChartRef = graphqlObjectRef<HighlightComparisonChart>(
  "HighlightComparisonChart",
);
const columnChartRef = graphqlObjectRef<HighlightColumnChart>(
  "HighlightColumnChart",
);
const dayChartRef = graphqlObjectRef<HighlightDayChart>("HighlightDayChart");
const shareChartRef = graphqlObjectRef<HighlightShareChart>(
  "HighlightShareChart",
);
const weekdayChartRef = graphqlObjectRef<HighlightWeekdayChart>(
  "HighlightWeekdayChart",
);
const countChartRef = graphqlObjectRef<HighlightCountChart>(
  "HighlightCountChart",
);
const progressChartRef = graphqlObjectRef<HighlightProgressChart>(
  "HighlightProgressChart",
);
const timeChartRef = graphqlObjectRef<HighlightTimeChart>("HighlightTimeChart");
const listChartRef = graphqlObjectRef<HighlightListChart>("HighlightListChart");
const rankingChartRef = graphqlObjectRef<HighlightRankingChart>(
  "HighlightRankingChart",
);
const lineChartRef = graphqlObjectRef<HighlightLineChart>("HighlightLineChart");
const bcsChartRef = graphqlObjectRef<HighlightBcsChart>("HighlightBcsChart");
const memoChartRef = graphqlObjectRef<HighlightMemoChart>("HighlightMemoChart");

const CHART_REFS = {
  comparison: comparisonChartRef,
  column: columnChartRef,
  day: dayChartRef,
  share: shareChartRef,
  weekday: weekdayChartRef,
  count: countChartRef,
  progress: progressChartRef,
  time: timeChartRef,
  list: listChartRef,
  ranking: rankingChartRef,
  line: lineChartRef,
  bcs: bcsChartRef,
  memo: memoChartRef,
} satisfies Record<HighlightChartType, unknown>;

const valueRef = graphqlObjectRef<HighlightChartValue>("HighlightChartValue");
const dayRef = graphqlObjectRef<HighlightChartDay>("HighlightChartDay");
const comparisonGroupRef = graphqlObjectRef<
  HighlightComparisonChart["groups"][number]
>("HighlightComparisonGroup");
const columnRef =
  graphqlObjectRef<HighlightColumnChart["columns"][number]>("HighlightColumn");
const listItemRef =
  graphqlObjectRef<HighlightListChart["items"][number]>("HighlightListItem");
type Line = HighlightLineChart["lines"][number];
const lineRef = graphqlObjectRef<Line>("HighlightLine");
const linePointRef =
  graphqlObjectRef<Line["points"][number]>("HighlightLinePoint");
const lineBandRef =
  graphqlObjectRef<NonNullable<Line["band"]>>("HighlightLineBand");

const DESCRIPTIONS = {
  value: "大きさ。描くためだけに使い、表示には valueText を使う",
  valueText: "表示する値。単位も付いている（「82日」など）",
  isEmphasized: "強調して描くか",
  note: "グラフの下に添える補足",
} as const;

/** グラフの配列の数の目安（クエリの上限を数えるのに使う） */
const complexityOf = (multiplier: number) => ({ field: 1, multiplier });

export function defineHighlightChartUnion(builder: GraphqlBuilder) {
  builder.objectType(valueRef(builder), {
    description: "ハイライトのグラフの、名前と大きさを持つ 1 本",
    fields: (t) => ({
      label: t.exposeString("label"),
      value: t.exposeFloat("value", { description: DESCRIPTIONS.value }),
      valueText: t.exposeString("valueText", {
        description: DESCRIPTIONS.valueText,
      }),
      isEmphasized: t.exposeBoolean("isEmphasized", {
        description: DESCRIPTIONS.isEmphasized,
      }),
    }),
  });
  builder.objectType(dayRef(builder), {
    description: "ハイライトのグラフの 1 日",
    fields: (t) => ({
      date: t.expose("date", { type: "LocalDate" }),
      isMarked: t.exposeBoolean("isMarked", {
        description: "記録がある日など、印を付ける日か",
      }),
    }),
  });

  builder.objectType(comparisonGroupRef(builder), {
    description: "比較の横棒の 1 組",
    fields: (t) => ({
      title: t.exposeString("title", {
        nullable: true,
        description: "組の名前。1 組だけのときは null",
      }),
      bars: t.field({
        type: [valueRef(builder)],
        complexity: complexityOf(2),
        resolve: ({ bars }) => bars,
      }),
    }),
  });
  builder.objectType(comparisonChartRef(builder), {
    description: "比較の横棒。2 組を並べることもある",
    fields: (t) => ({
      groups: t.field({
        type: [comparisonGroupRef(builder)],
        complexity: complexityOf(2),
        resolve: ({ groups }) => groups,
      }),
      note: t.exposeString("note", {
        nullable: true,
        description: DESCRIPTIONS.note,
      }),
    }),
  });

  builder.objectType(columnRef(builder), {
    description: "縦棒の 1 本",
    fields: (t) => ({
      label: t.exposeString("label", {
        description:
          "「11月」「火」など。すべての棒に付けてあるため、入りきらないときは間引く",
      }),
      value: t.exposeFloat("value", {
        nullable: true,
        description: `${DESCRIPTIONS.value}。まだ来ていない月や、記録が足りず求められない日は null`,
      }),
      valueText: t.exposeString("valueText", {
        nullable: true,
        description: `${DESCRIPTIONS.valueText}。value が null なら null`,
      }),
      isEmphasized: t.exposeBoolean("isEmphasized", {
        description: DESCRIPTIONS.isEmphasized,
      }),
    }),
  });
  builder.objectType(columnChartRef(builder), {
    description: "縦棒。曜日・週・月・記録ごとに、時間の順に並べる",
    fields: (t) => ({
      columns: t.field({
        type: [columnRef(builder)],
        complexity: complexityOf(12),
        resolve: ({ columns }) => columns,
      }),
      average: t.exposeFloat("average", {
        nullable: true,
        description: "平均の点線を引く値。null なら引かない",
      }),
      note: t.exposeString("note", {
        nullable: true,
        description: DESCRIPTIONS.note,
      }),
    }),
  });

  builder.objectType(dayChartRef(builder), {
    description: "日ごとの帯。期間の日をすべて並べ、印のある日を高くする",
    fields: (t) => ({
      days: t.field({
        type: [dayRef(builder)],
        description: "古い順",
        complexity: complexityOf(30),
        resolve: ({ days }) => days,
      }),
      startLabel: t.exposeString("startLabel"),
      endLabel: t.exposeString("endLabel"),
      markedLabel: t.exposeString("markedLabel", {
        nullable: true,
        description: "印のある日の下に添える文字（「12月17日」など）",
      }),
    }),
  });

  builder.objectType(shareChartRef(builder), {
    description: "割合の帯。1 本を区切り、下に内訳を並べる",
    fields: (t) => ({
      segments: t.field({
        type: [valueRef(builder)],
        complexity: complexityOf(3),
        resolve: ({ segments }) => segments,
      }),
    }),
  });

  const WeekdayMarkEnum = builder.enumType("HighlightWeekdayMark", {
    description:
      "印のある日の丸の描き方。FILL=塗るだけ、CHECK=塗りの中にチェック、CROSS=塗りの中にバツ",
    values: graphqlEnumValues(HIGHLIGHT_WEEKDAY_MARKS),
  });
  builder.objectType(weekdayChartRef(builder), {
    description: "曜日の丸。7 日分を並べ、印のある日を塗る",
    fields: (t) => ({
      days: t.field({
        type: [dayRef(builder)],
        description: "古い順",
        complexity: complexityOf(7),
        resolve: ({ days }) => days,
      }),
      mark: t.expose("mark", { type: WeekdayMarkEnum }),
    }),
  });

  builder.objectType(countChartRef(builder), {
    description: "回数の四角。1 回を 1 つの四角にし、塗りと枠で分ける",
    fields: (t) => ({
      filledCount: t.exposeInt("filledCount", { description: "塗りの数" }),
      outlinedCount: t.exposeInt("outlinedCount", {
        description: "枠だけの数。塗りの後に並べる",
      }),
      note: t.exposeString("note", {
        nullable: true,
        description: "塗りと枠の意味",
      }),
    }),
  });

  builder.objectType(progressChartRef(builder), {
    description: "進み具合の線。始まりから終わりまでの、今の位置に印を付ける",
    fields: (t) => ({
      startLabel: t.exposeString("startLabel"),
      currentLabel: t.exposeString("currentLabel", {
        description: "印の下の文字（「きょう」など）",
      }),
      endLabel: t.exposeString("endLabel"),
      progress: t.exposeFloat("progress", {
        description: "印の位置。始まりが 0、終わりが 1",
      }),
    }),
  });

  builder.objectType(timeChartRef(builder), {
    description: "時刻の線。0 時から 24 時までの線の上に、点を置く",
    fields: (t) => ({
      times: t.expose("times", {
        type: ["LocalTime"],
        complexity: complexityOf(30),
      }),
    }),
  });

  builder.objectType(listItemRef(builder), {
    description: "項目の一覧の 1 行",
    fields: (t) => ({
      label: t.exposeString("label"),
      valueText: t.exposeString("valueText", { description: "表示する値" }),
      isEmphasized: t.exposeBoolean("isEmphasized", {
        description: DESCRIPTIONS.isEmphasized,
      }),
    }),
  });
  builder.objectType(listChartRef(builder), {
    description: "項目の一覧。印・名前・値の行を並べる",
    fields: (t) => ({
      items: t.field({
        type: [listItemRef(builder)],
        complexity: complexityOf(3),
        resolve: ({ items }) => items,
      }),
    }),
  });

  builder.objectType(rankingChartRef(builder), {
    description: "順位の横棒。大きい順",
    fields: (t) => ({
      items: t.field({
        type: [valueRef(builder)],
        complexity: complexityOf(3),
        resolve: ({ items }) => items,
      }),
    }),
  });

  builder.objectType(linePointRef(builder), {
    description: "折れ線の 1 点",
    fields: (t) => ({
      date: t.expose("date", {
        type: "LocalDate",
        description: "横の位置は日付で決まる",
      }),
      value: t.exposeFloat("value", { description: DESCRIPTIONS.value }),
      valueText: t.exposeString("valueText", {
        description: `${DESCRIPTIONS.valueText}。始めと終わりの点だけに出す`,
      }),
    }),
  });
  builder.objectType(lineBandRef(builder), {
    description: "折れ線の背景に付ける幅",
    fields: (t) => ({
      min: t.exposeFloat("min"),
      max: t.exposeFloat("max"),
    }),
  });
  builder.objectType(lineRef(builder), {
    description: "折れ線の 1 段",
    fields: (t) => ({
      title: t.exposeString("title", {
        nullable: true,
        description: "段の名前。1 段だけのときは null",
      }),
      points: t.field({
        type: [linePointRef(builder)],
        description: "古い順",
        complexity: complexityOf(12),
        resolve: ({ points }) => points,
      }),
      startLabel: t.exposeString("startLabel", { nullable: true }),
      endLabel: t.exposeString("endLabel", { nullable: true }),
      band: t.field({
        type: lineBandRef(builder),
        nullable: true,
        resolve: ({ band }) => band,
      }),
    }),
  });
  builder.objectType(lineChartRef(builder), {
    description: "折れ線。2 段にすることもある",
    fields: (t) => ({
      lines: t.field({
        type: [lineRef(builder)],
        complexity: complexityOf(2),
        resolve: ({ lines }) => lines,
      }),
    }),
  });

  builder.objectType(bcsChartRef(builder), {
    description:
      "BCS（ボディコンディションスコア）の段階。1〜5 の枠を並べ、今回を塗り、前回を点線にする",
    fields: (t) => ({
      score: t.exposeInt("score", { description: "今回。1〜5" }),
      previousScore: t.exposeInt("previousScore", {
        nullable: true,
        description: "前回。比べないときは null",
      }),
      note: t.exposeString("note", {
        nullable: true,
        description: DESCRIPTIONS.note,
      }),
    }),
  });

  builder.objectType(memoChartRef(builder), {
    description: "メモの引用",
    fields: (t) => ({
      body: t.exposeString("body", { description: "メモの本文" }),
      caption: t.exposeString("caption", {
        description: "日付とラベル（「2025年12月22日・日常」など）",
      }),
    }),
  });

  return builder.unionType("HighlightChart", {
    description:
      "ハイライトのグラフ。後から種類が増えることがあるため、知らない種類のときは、グラフを描かずに文だけを出すこと",
    types: Object.values(CHART_REFS).map((ref) => ref(builder)),
    resolveType: (chart: HighlightChart) => CHART_REFS[chart.type](builder),
  });
}
