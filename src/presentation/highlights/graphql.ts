import type { Cat } from "@/db/schema";
import { evaluateHighlights } from "@/domain/highlights";
import {
  HIGHLIGHT_GROUPS,
  HIGHLIGHT_RECORD_TYPES,
  type Highlight,
} from "@/domain/highlights/highlight";
import type { HighlightSources } from "@/domain/highlights/sources";
import { listHighlightSources } from "@/infrastructure/highlights/queries";
import { catRef } from "@/presentation/cats/graphql";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/presentation/graphql/builder";
import {
  graphqlEnumValues,
  graphqlNameEnumValues,
} from "@/presentation/graphql/enumValues";
import { invalidInputError } from "@/presentation/graphql/errors";
import { graphqlLoader } from "@/presentation/graphql/loader";
import { getNaiveUtcNow } from "@/shared/datetime";
import { logError } from "@/shared/logError";
import { defineHighlightChartUnion } from "./chartGraphql";

const highlightRef = graphqlObjectRef<Highlight>("Highlight");

const sourcesLoader = graphqlLoader<HighlightSources>((catIds, _args, ctx) =>
  listHighlightSources(catIds, getNaiveUtcNow(), ctx.env.DB),
);

/** 1 匹の猫に一度に出るカードの数の、多めの目安（クエリの上限を数えるのに使う） */
const MANY_HIGHLIGHTS = 50;

export function defineHighlightGraphql(builder: GraphqlBuilder) {
  const HighlightGroupEnum = builder.enumType("HighlightGroup", {
    description:
      "ハイライトのまとまり。ATTENTION=気にしておきたいこと、DIFFERENCE=いつもとの違い、HABIT=習慣と傾向、MILESTONE=節目と予定",
    values: graphqlEnumValues(HIGHLIGHT_GROUPS),
  });
  const HighlightRecordTypeEnum = builder.enumType("HighlightRecordType", {
    description:
      "ハイライトのもとになる記録の種類。タイムラインの種別（TimelineEntryType）のほかに、RECORD_STREAK=記録の続き、RECORD_COUNT=記録の数、FAMILY=家族の記録がある",
    values: graphqlNameEnumValues(HIGHLIGHT_RECORD_TYPES),
  });

  builder.objectType(highlightRef(builder), {
    description: "ハイライト。記録からわかったことを、1 つずつ文とグラフで表す",
    fields: (t) => ({
      // 種類は 200 を超える前提で、足すたびにスキーマが変わらないよう、enum にしない
      kind: t.exposeString("kind", {
        description:
          "種類を表す、変わらない名前（shampooElapsed など）。1 匹のねこの中では重ならないため、一覧のキーに使える。後から増えるので、知らない種類も、文とグラフをそのまま出すこと",
      }),
      group: t.expose("group", { type: HighlightGroupEnum }),
      recordTypes: t.field({
        type: [HighlightRecordTypeEnum],
        description:
          "もとになる記録の種類。1 つか 2 つで、2 つの記録をまたぐときは、主なものが先",
        complexity: { field: 1, multiplier: 2 },
        resolve: ({ recordTypes }) => [...recordTypes],
      }),
      text: t.exposeString("text", { description: "そのまま表示する文" }),
      chart: t.field({
        type: defineHighlightChartUnion(builder),
        nullable: true,
        description: "文の下に描くグラフ。null なら文だけを出す",
        resolve: ({ chart }) => chart,
      }),
    }),
  });

  builder.objectField(catRef(builder), "highlights", (t) =>
    t.field({
      type: [highlightRef(builder)],
      // 補足の情報なので、読めなくても、ねこのほかの項目は返せるようにする
      nullable: true,
      directives: { internal: {} },
      description:
        "ハイライト。見せたい順で、出すものがなければ空になる。先頭の 3 件は、なるべく違う記録のものにする。今日（日本時間）を基準に、読むたびに求める。null は、求められなかったとき",
      args: {
        first: t.arg.int({
          description: "先頭から読む件数（1 以上）。省略するとすべて",
        }),
      },
      complexity: ({ first }) => ({
        field: 1,
        multiplier: Math.max(first ?? MANY_HIGHLIGHTS, 1),
      }),
      resolve: (cat, { first }, ctx) => {
        if (first != null && first < 1) {
          throw invalidInputError({
            first: ["件数は 1 以上で指定してください"],
          });
        }
        return listHighlights(cat, first ?? undefined, ctx);
      },
    }),
  );
}

/** 並び順はすべてのカードがそろわないと決まらないため、`first` を指定してもすべて求めてから切り出す */
async function listHighlights(
  cat: Cat,
  first: number | undefined,
  ctx: Parameters<typeof sourcesLoader>[0],
): Promise<Highlight[]> {
  const sources = await sourcesLoader(ctx, null).load(cat.id);
  if (!sources) {
    throw new Error("ハイライトのもとになる記録を読めませんでした");
  }
  return evaluateHighlights(cat, sources, getNaiveUtcNow(), (error, kinds) =>
    logError("ハイライトの一部を求められませんでした", error, {
      catId: cat.id,
      kinds,
    }),
  ).slice(0, first);
}
