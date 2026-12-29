import type { MemoLabelView } from "@/domain/memo-records/memoLabel";
import { Link } from "@/features/navigation/Link";
import styles from "./MemoLabelChip.module.css";

type MemoLabelChipProps = {
  label: Pick<MemoLabelView, "name">;
};

/** メモのラベル 1 つの表示 */
export function MemoLabelChip({ label }: MemoLabelChipProps) {
  return <span className={styles.chip}>{label.name}</span>;
}

type MemoLabelListProps = {
  labels: readonly MemoLabelView[];
  /** 指定すると、ラベルを、そのラベルで絞り込んだ一覧へのリンクにする */
  getHref?: (labelId: string) => string;
  className?: string;
};

/** メモに付いているラベルの並び。ラベルがなければ何も表示しない */
export function MemoLabelList({
  labels,
  getHref,
  className,
}: MemoLabelListProps) {
  if (labels.length === 0) {
    return null;
  }
  return (
    <ul
      className={[styles.list, className].filter(Boolean).join(" ")}
      aria-label="ラベル"
    >
      {labels.map((label) => (
        <li key={label.id}>
          {getHref ? (
            <Link
              href={getHref(label.id)}
              className={styles.link}
              title={`「${label.name}」のラベルで絞り込む`}
            >
              <MemoLabelChip label={label} />
            </Link>
          ) : (
            <MemoLabelChip label={label} />
          )}
        </li>
      ))}
    </ul>
  );
}
