import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbChevronRight } from "react-icons/tb";
import { fromGraphqlNameEnum } from "@/presentation/graphql/enumValues";
import { Link } from "@/presentation/navigation/Link";
import { HighlightChart } from "./charts/HighlightChart";
import styles from "./HighlightCard.module.css";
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
 * ハイライト 1 枚。もとになる記録のアイコンと名前・文・グラフを縦に並べる。
 * 記録の一覧があるものは、カードのどこを押しても一覧へ移る。`kind` では見た目を分けない
 */
export function HighlightCard({ catId, highlight }: HighlightCardProps) {
  const { text, chart } = highlight;
  const recordTypes = highlight.recordTypes.map(fromGraphqlNameEnum);
  // 2 つの記録をまたぐカードは、先に書いてあるほうの一覧へ移る
  const href = highlightRecordHref(recordTypes[0], catId);

  return (
    <article className={styles.card} data-linked={href ? true : undefined}>
      <p className={styles.header}>
        <span className={styles.icons} aria-hidden="true">
          {recordTypes.map((type) => (
            <ScaledIcon
              key={type}
              icon={HIGHLIGHT_RECORD_TYPE_ICON[type]}
              size={24}
            />
          ))}
        </span>
        <span className={styles.name}>
          {recordTypes
            .map((type) => HIGHLIGHT_RECORD_TYPE_LABEL[type])
            .join("と")}
        </span>
        {href ? (
          <ScaledIcon
            className={styles.chevron}
            icon={TbChevronRight}
            size={20}
            aria-hidden="true"
          />
        ) : null}
      </p>
      <p className={styles.text}>
        {href ? (
          // 文だけをリンクにして、押せる範囲を CSS でカード全体に広げる。カードごとリンクにすると、
          // グラフの文字まですべてつながった、長いリンクの名前になるため
          <Link href={href} className={styles.link}>
            {text}
          </Link>
        ) : (
          text
        )}
      </p>
      {chart ? <HighlightChart chart={chart} /> : null}
    </article>
  );
}
