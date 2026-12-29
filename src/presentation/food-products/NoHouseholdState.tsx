import { FoodProductIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { Surface } from "@/presentation/shared/Surface";
import styles from "./FoodProductsPage.module.css";

/** 所属している家がなく、ごはん商品を登録できないときの案内 */
export function NoHouseholdState() {
  return (
    <Surface className={styles.emptyState}>
      <ScaledIcon icon={FoodProductIcon} aria-hidden="true" size={32} />
      <p>所属している家がありません。</p>
      <p>
        ごはん商品を登録するには家が必要です。設定の「家の設定」から家を作成してください。
      </p>
    </Surface>
  );
}
