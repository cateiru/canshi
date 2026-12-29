import { HighlightCard } from "./HighlightCard";
import styles from "./HighlightList.module.css";
import type { HighlightCardFieldsFragment } from "./highlights.generated";

type HighlightListProps = {
  catId: string;
  highlights: readonly HighlightCardFieldsFragment[];
};

/** ハイライトのカードを、渡した順に並べる */
export function HighlightList({ catId, highlights }: HighlightListProps) {
  return (
    <ul className={styles.list}>
      {highlights.map((highlight) => (
        <li key={highlight.kind}>
          <HighlightCard catId={catId} highlight={highlight} />
        </li>
      ))}
    </ul>
  );
}
