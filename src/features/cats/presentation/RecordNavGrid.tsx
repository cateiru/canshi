import { NavCard } from "@/components/ui";
import { recordIconTransition } from "@/features/shared/recordIconTransition";
import styles from "./RecordNavGrid.module.css";
import { RECORD_NAV_ITEMS, recordPagePath } from "./recordNav";

type RecordNavGridProps = {
  catId: string;
};

/**
 * アイコンの猫は、猫のページのレイアウト（CatCoatIconScope）でその猫の毛色に塗る。
 * 押したアイコンは、移った先の記録のページの見出しまで動かす
 */
export function RecordNavGrid({ catId }: RecordNavGridProps) {
  return (
    <div className={styles.grid}>
      {RECORD_NAV_ITEMS.map((item) => (
        <NavCard
          key={item.page}
          href={recordPagePath(catId, item.page)}
          layout="tile"
          icon={item.icon}
          iconTransition={recordIconTransition(item.page)}
          title={item.label}
        />
      ))}
    </div>
  );
}
