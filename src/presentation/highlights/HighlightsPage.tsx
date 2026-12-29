import { TbBulb } from "react-icons/tb";
import { Breadcrumb, RecordEmptyState } from "@/components/ui";
import { GraphqlQueryFallback } from "@/presentation/graphql/client/GraphqlQueryFallback";
import { useGraphqlQuery } from "@/presentation/graphql/client/useGraphqlQuery";
import { notFound } from "@/presentation/navigation/router";
import { PageTitle } from "@/presentation/shared/PageTitle";
import { RecordPageHeading } from "@/presentation/shared/RecordPageHeading";
import { HighlightList } from "./HighlightList";
import styles from "./HighlightsPage.module.css";
import { HighlightsPageDocument } from "./highlights.generated";

/** 猫のハイライトを、読んだ順（見せたい順）のまま、1 つの一覧にすべて並べる */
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

      {highlights.length > 0 ? (
        <HighlightList catId={catId} highlights={highlights} />
      ) : (
        <RecordEmptyState icon={TbBulb}>
          表示できるハイライトがありません。
        </RecordEmptyState>
      )}
    </main>
  );
}
