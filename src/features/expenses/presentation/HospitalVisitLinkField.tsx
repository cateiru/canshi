"use client";

import { Button, Checkbox, FormGroup } from "@/components/ui";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import styles from "./ExpenseForm.module.css";
import {
  type LinkableHospitalVisitFragment,
  LinkableHospitalVisitsDocument,
} from "./expenses.generated";

/**
 * 紐付けの候補の取得状態。取得に失敗したときは「候補なし」と区別し、
 * 既存の紐付けを外してしまわないよう保存を止めて再取得を促す
 */
export type LinkableHospitalVisitsState =
  | { status: "loading" }
  | { status: "error"; retry: () => void }
  | { status: "loaded"; visits: LinkableHospitalVisitFragment[] };

/**
 * 支出日と同じ日の、家の通院記録（紐付けの候補）を読む。編集中の支出記録にすでに紐付いている通院記録も含める。
 * 選んだものだけが保存されるため、前に読んだ古い候補は使わない（`forEditing`）
 */
export function useLinkableHospitalVisits({
  householdId,
  date,
  expenseId,
  enabled,
}: {
  householdId: string;
  /** 支出日（`YYYY-MM-DD`）。入力の途中は空になる */
  date: string;
  expenseId: string | undefined;
  /** カテゴリが「病院」か。そうでないあいだは読まない */
  enabled: boolean;
}): LinkableHospitalVisitsState {
  const query = useGraphqlQuery(
    LinkableHospitalVisitsDocument,
    { householdId, date, expenseId },
    { forEditing: true, enabled: enabled && date !== "" },
  );
  if (date === "") {
    return { status: "loaded", visits: [] };
  }
  if (query.status === "success") {
    return { status: "loaded", visits: query.data.linkableHospitalVisits };
  }
  return query;
}

type HospitalVisitLinkFieldProps = {
  /** 編集中の支出記録の ID。この支出に紐付いている通院記録は選択できる */
  expenseId?: string;
  /** 支出日（`YYYY-MM-DD`）。受診日が違う通院記録は日付も表示する */
  spentDate: string;
  /** 支出日と同じ日の通院記録の取得状態 */
  visitsState: LinkableHospitalVisitsState;
  selectedIds: ReadonlySet<string>;
  onChange: (visit: LinkableHospitalVisitFragment, isSelected: boolean) => void;
  isDisabled: boolean;
  errorMessage?: string;
};

/** カテゴリ「病院」の支出記録に、同じ日の通院記録（複数の猫の分も含む）を紐付ける欄 */
export function HospitalVisitLinkField({
  expenseId,
  spentDate,
  visitsState,
  selectedIds,
  onChange,
  isDisabled,
  errorMessage,
}: HospitalVisitLinkFieldProps) {
  return (
    <FormGroup
      legend="関連する通院記録"
      description="支出日と同じ日の通院記録を紐付けられます。一度に複数のねこを診てもらった場合は、まとめて選んでください。選んだ通院記録のねこは関連するねこにも追加され、金額は通院記録の病院代として表示されます。"
      errorMessage={errorMessage}
      isDisabled={isDisabled}
      aria-busy={visitsState.status === "loading"}
    >
      {visitsState.status === "loading" ? (
        <p className={styles.hint}>通院記録を読み込んでいます...</p>
      ) : visitsState.status === "error" ? (
        <div className={styles.loadError}>
          <p className={styles.errorMessage} role="alert">
            通院記録を読み込めませんでした。紐付けが外れないよう、読み込み直してから保存してください。
          </p>
          <Button onPress={visitsState.retry}>読み込み直す</Button>
        </div>
      ) : visitsState.visits.length === 0 ? (
        <p className={styles.hint}>支出日に通院記録はありません。</p>
      ) : (
        <div className={styles.visitList}>
          {visitsState.visits.map((visit) => {
            const linkedToOther =
              visit.expense != null && visit.expense.id !== expenseId;
            const visitedLabel =
              visit.visitedDate === spentDate
                ? visit.visitedTime
                : `${visit.visitedDate} ${visit.visitedTime}`;
            return (
              <Checkbox
                key={visit.id}
                name="hospitalVisitIds"
                value={visit.id}
                isSelected={selectedIds.has(visit.id)}
                isDisabled={linkedToOther}
                onChange={(isSelected) => onChange(visit, isSelected)}
              >
                {visitedLabel} {visit.cat.name}：{visit.reason}
                {linkedToOther ? "（ほかの支出記録に紐付け済み）" : ""}
              </Checkbox>
            );
          })}
        </div>
      )}
    </FormGroup>
  );
}
