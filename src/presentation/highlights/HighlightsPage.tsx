import { TbBulb } from "react-icons/tb";
import { Breadcrumb, Heading, RecordEmptyState } from "@/components/ui";
import { HIGHLIGHT_GROUPS } from "@/domain/highlights/highlight";
import { HIGHLIGHT_GROUP_LABEL } from "@/domain/highlights/labels";
import { GraphqlQueryFallback } from "@/presentation/graphql/client/GraphqlQueryFallback";
import { useGraphqlQuery } from "@/presentation/graphql/client/useGraphqlQuery";
import { fromGraphqlEnum } from "@/presentation/graphql/enumValues";
import { notFound } from "@/presentation/navigation/router";
import { PageTitle } from "@/presentation/shared/PageTitle";
import { RecordPageHeading } from "@/presentation/shared/RecordPageHeading";
import { HighlightList } from "./HighlightList";
import styles from "./HighlightsPage.module.css";
import { HighlightsPageDocument } from "./highlights.generated";

/** 猫のハイライトを、まとまりごとに見出しを付けてすべて並べる */
export function HighlightsPage({ catId }: { catId: string }) {
  const query = useGraphqlQuery(HighlightsPageDocument, { catId });

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat } = query.data;
  if (!cat) {
    notFound();
  }
  const highlights = cat.highlights ?? [];

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}のハイライト`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "ハイライト" },
        ]}
      />
      <RecordPageHeading icon={TbBulb}>
        {cat.name}のハイライト
      </RecordPageHeading>

      {highlights.length === 0 ? (
        <RecordEmptyState icon={TbBulb}>
          表示できるハイライトがありません。
        </RecordEmptyState>
      ) : null}
      {HIGHLIGHT_GROUPS.map((group) => {
        // 並び順は、まとまりの中でも読んだときのまま（見せたい順）にする
        const grouped = highlights.filter(
          (highlight) => fromGraphqlEnum(highlight.group) === group,
        );
        const headingId = `highlights-${group}`;
        return grouped.length > 0 ? (
          <section
            key={group}
            className={styles.group}
            aria-labelledby={headingId}
          >
            <Heading level={2} size="md" id={headingId}>
              {HIGHLIGHT_GROUP_LABEL[group]}
            </Heading>
            <HighlightList catId={catId} highlights={grouped} />
          </section>
        ) : null;
      })}
    </main>
  );
}
