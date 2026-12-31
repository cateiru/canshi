import type { Cat } from "@/db/schema";
import { isMemorialCat } from "@/domain/cats/memorial";
import type { LocalDate } from "@/domain/notifications/rules/localDate";
import type { HighlightClock } from "./clock";
import type { Highlight } from "./highlight";
import type { HighlightSources } from "./sources";

/** 記録のほかに、カードの条件に使うもの */
export type HighlightContext = {
  cat: Cat;
  /** 日本時間のきょう。日数で決まるカードは、こちらを使う */
  today: LocalDate;
  /** 今の時刻まで要るカードで使う。求めた結果を残しておけるよう、今の時刻そのものは渡さない */
  clock: Pick<HighlightClock, "hasPassed" | "hoursSince">;
};

/** 条件を満たしたときに出す中身。種類やまとまりのように、いつも同じものは定義に書く */
export type HighlightContent = Pick<
  Highlight,
  "text" | "chart" | "recordedAt" | "placement" | "topic" | "hides"
>;

/** カード 1 種類の定義 */
export type HighlightCard<Input> = Pick<
  Highlight,
  "kind" | "group" | "recordTypes"
> & {
  /** メモリーへ移した猫にも出すか。体調や変化のカードは出さないため、省略すると出さない */
  isShownForMemorial?: boolean;
  /** 出す条件を満たすときは中身、満たさないときは null を返す。純粋な関数にする */
  evaluate: (
    input: Input,
    context: HighlightContext,
  ) => HighlightContent | null;
};

/** 同じ記録から決めるカードの組 */
export type HighlightSet = {
  kinds: readonly string[];
  evaluate: (
    sources: HighlightSources,
    context: HighlightContext,
    onError: HighlightErrorHandler,
  ) => Highlight[];
};

/** 求められなかったカードの種類を受け取る。渡した側で残す */
export type HighlightErrorHandler = (
  error: unknown,
  kinds: readonly string[],
) => void;

/**
 * カードの組を作る。`prepare` では、組の中のいくつかのカードで使う値（ふだんの間隔など）を 1 回だけ求める。
 * 記録がないときのように、どのカードも出さないときは null を返す。
 *
 * 種類が多いため、1 枚の不具合でほかのカードまで消えないよう、例外は 1 枚ずつ捕まえて `onError` に渡す
 */
export function defineHighlightSet<Input>(
  prepare: (
    sources: HighlightSources,
    context: HighlightContext,
  ) => Input | null,
  cards: readonly HighlightCard<Input>[],
): HighlightSet {
  const kindsOf = (targets: typeof cards) => targets.map(({ kind }) => kind);
  return {
    kinds: kindsOf(cards),
    evaluate(sources, context, onError) {
      const shown = isMemorialCat(context.cat)
        ? cards.filter(({ isShownForMemorial }) => isShownForMemorial)
        : cards;
      if (shown.length === 0) {
        return [];
      }
      let input: Input | null;
      try {
        input = prepare(sources, context);
      } catch (error) {
        onError(error, kindsOf(shown));
        return [];
      }
      if (input === null) {
        return [];
      }
      const highlights: Highlight[] = [];
      for (const card of shown) {
        const { kind, group, recordTypes } = card;
        try {
          const content = card.evaluate(input, context);
          if (content) {
            highlights.push({ kind, group, recordTypes, ...content });
          }
        } catch (error) {
          onError(error, [kind]);
        }
      }
      return highlights;
    },
  };
}
