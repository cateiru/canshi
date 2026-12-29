import { HighlightCard as SharedHighlightCard } from "@canshi/shared/ui/HighlightCard";
import { fromGraphqlNameEnum } from "@/presentation/graphql/enumValues";
import { Link } from "@/presentation/navigation/Link";
import { HighlightChart } from "./HighlightChart";
import type { HighlightCardFieldsFragment } from "./highlights.generated";
import {
  HIGHLIGHT_RECORD_TYPE_ICON,
  HIGHLIGHT_RECORD_TYPE_LABEL,
  highlightRecordHref,
} from "./recordTypes";

type HighlightCardProps = {
  catId: string;
  highlight: HighlightCardFieldsFragment;
};

/**
 * GraphQL で読んだハイライト 1 枚を、共通のカードで表示する。記録の一覧があるものは、一覧へ移れる。
 * `kind` では見た目を分けない
 */
export function HighlightCard({ catId, highlight }: HighlightCardProps) {
  const { text, chart } = highlight;
  const recordTypes = highlight.recordTypes.map(fromGraphqlNameEnum);

  return (
    <SharedHighlightCard
      records={recordTypes.map((type) => ({
        name: HIGHLIGHT_RECORD_TYPE_LABEL[type],
        icon: HIGHLIGHT_RECORD_TYPE_ICON[type],
      }))}
      text={text}
      // 2 つの記録をまたぐカードは、先に書いてあるほうの一覧へ移る
      href={highlightRecordHref(recordTypes[0], catId) ?? undefined}
      linkComponent={Link}
    >
      {chart ? <HighlightChart chart={chart} /> : null}
    </SharedHighlightCard>
  );
}
