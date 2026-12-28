import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbCalendar, TbPencil } from "react-icons/tb";
import { Badge, IconButtonLink, RecordCard } from "@/components/ui";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { hospitalVisitOptionLabel } from "@/features/hospital-visits/domain/labels";
import { toMediaAssetViews } from "@/features/media/presentation/graphqlMedia";
import { MediaGallery } from "@/features/media/presentation/MediaGallery";
import { toRecordContributions } from "@/features/record-contributors/presentation/graphqlContributions";
import { RecordContributors } from "@/features/record-contributors/presentation/RecordContributors";
import { DeleteRecordButton } from "@/features/shared/DeleteRecordButton";
import { EXPENSE_CATEGORY_LABEL, formatYen } from "../domain/labels";
import styles from "./ExpenseList.module.css";
import type {
  DeleteExpenseMutationVariables,
  ExpenseListItemFragment,
} from "./expenses.generated";

type ExpenseListProps = {
  catId: string;
  expenses: ExpenseListItemFragment[];
  /** 支出記録を削除する（`useGraphqlDelete`） */
  onDelete: (variables: DeleteExpenseMutationVariables) => Promise<boolean>;
  /** true なら編集・削除の導線を出さない（メモリーへ移した猫のページ） */
  readOnly?: boolean;
};

export function ExpenseList({
  catId,
  expenses,
  onDelete,
  readOnly = false,
}: ExpenseListProps) {
  return (
    <ul className={styles.list}>
      {expenses.map((expense) => {
        const title = `${EXPENSE_CATEGORY_LABEL[fromGraphqlEnum(expense.category)]} ${formatYen(expense.amountYen)}`;
        const relatedCatNames = expense.cats.map(({ name }) => name);
        // 複数の猫の通院記録を紐付けられるため、どの猫の通院かも併記する
        const relatedHospitalVisitLabels = expense.hospitalVisits.map(
          (visit) => `${hospitalVisitOptionLabel(visit)}（${visit.cat.name}）`,
        );
        return (
          <li key={expense.id}>
            <RecordCard aria-label={title}>
              <div className={styles.recordHeader}>
                <p className={styles.date}>
                  <ScaledIcon icon={TbCalendar} aria-hidden="true" size={16} />
                  <time dateTime={expense.spentDate}>{expense.spentDate}</time>
                </p>
                <div className={styles.cardActions}>
                  <RecordContributors
                    contributors={toRecordContributions(expense.contributions)}
                  />
                  {readOnly ? null : (
                    <>
                      {" "}
                      <IconButtonLink
                        href={`/cats/${catId}/expenses/${expense.id}/edit`}
                        icon={TbPencil}
                        aria-label={`${title}の支出を編集する`}
                        title="編集する"
                      />
                      <DeleteRecordButton
                        action={() => onDelete({ id: expense.id })}
                        title="支出記録の削除"
                        description="この支出記録を削除しますか？関連するすべてのねこの一覧・タイムラインから削除されます。この操作は取り消せません。"
                        iconOnly
                      />
                    </>
                  )}
                </div>
              </div>

              <div className={styles.amountRow}>
                <Badge color="accent">
                  {EXPENSE_CATEGORY_LABEL[fromGraphqlEnum(expense.category)]}
                </Badge>
                <h2 className={styles.amount}>
                  {formatYen(expense.amountYen)}
                </h2>
              </div>

              <dl className={styles.details}>
                <div>
                  <dt>関連するねこ</dt>
                  <dd>
                    {relatedCatNames.length > 0
                      ? relatedCatNames.join("、")
                      : "なし（共通の支出）"}
                  </dd>
                </div>
                {relatedHospitalVisitLabels.length > 0 ? (
                  <div>
                    <dt>関連する通院記録</dt>
                    <dd>{relatedHospitalVisitLabels.join("、")}</dd>
                  </div>
                ) : null}
                {expense.memo ? (
                  <div>
                    <dt>メモ</dt>
                    <dd className={styles.memo}>{expense.memo}</dd>
                  </div>
                ) : null}
              </dl>

              {expense.media.length > 0 ? (
                <div className={styles.media}>
                  <MediaGallery
                    assets={toMediaAssetViews(expense.media)}
                    title="レシートなどの写真"
                    fit="actual"
                  />
                </div>
              ) : null}
            </RecordCard>
          </li>
        );
      })}
    </ul>
  );
}
