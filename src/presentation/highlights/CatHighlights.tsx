import { useId } from "react";
import { ButtonLink, Heading } from "@/components/ui";
import { LEADING_HIGHLIGHT_COUNT } from "@/domain/highlights/highlight";
import { GraphqlQueryFallback } from "@/presentation/graphql/client/GraphqlQueryFallback";
import {
  type GraphqlQueryResult,
  useGraphqlQuery,
} from "@/presentation/graphql/client/useGraphqlQuery";
import styles from "./CatHighlights.module.css";
import { HighlightList } from "./HighlightList";
import {
  CatHighlightsDocument,
  type CatHighlightsQuery,
} from "./highlights.generated";

/**
 * 猫の詳細に出すハイライトを読む。残りは、すべてを見るページに出す。残りがあるかもわかるよう、出す件数より
 * 1 件多く読む
 */
export function useCatHighlights(catId: string) {
  return useGraphqlQuery(CatHighlightsDocument, {
    catId,
    first: LEADING_HIGHLIGHT_COUNT + 1,
  });
}

type CatHighlightsProps = {
  catId: string;
  /** `useCatHighlights` で読んだもの */
  query: GraphqlQueryResult<CatHighlightsQuery>;
};

/**
 * 猫の詳細に出す、先頭の数件のハイライト。1 件もなければ、見出しごと出さない。
 * 読めなかったときは、ここだけにエラーを出す
 */
export function CatHighlights({ catId, query }: CatHighlightsProps) {
  const headingId = useId();

  if (query.status === "loading") {
    return <GraphqlQueryFallback query={query} />;
  }
  const highlights =
    query.status === "success" ? (query.data.cat?.highlights ?? []) : [];
  if (query.status === "success" && highlights.length === 0) {
    return null;
  }
  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <Heading level={2} size="md" id={headingId}>
        ハイライト
      </Heading>
      {query.status === "error" ? (
        <GraphqlQueryFallback query={query} />
      ) : (
        <HighlightList
          catId={catId}
          highlights={highlights.slice(0, LEADING_HIGHLIGHT_COUNT)}
        />
      )}
      {highlights.length > LEADING_HIGHLIGHT_COUNT ? (
        <ButtonLink
          href={`/cats/${catId}/highlights`}
          variant="secondary"
          className={styles.more}
        >
          もっと見る
        </ButtonLink>
      ) : null}
    </section>
  );
}
