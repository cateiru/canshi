"use client";

import { useState } from "react";
import { TbCheck } from "react-icons/tb";
import {
  Button,
  Checkbox,
  FormField,
  FormGroup,
  FormRow,
  Select,
  Textarea,
} from "@/components/ui";
import type { ExpenseCategory } from "@/db/schema";
import { EXPENSE_CATEGORIES } from "@/db/schema";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { toMediaAssetViews } from "@/features/media/presentation/graphqlMedia";
import { MediaAttachmentField } from "@/features/media/presentation/MediaAttachmentField";
import { useMediaAttachments } from "@/features/media/presentation/useMediaAttachments";
import { useMediaFormAction } from "@/features/media/presentation/useMediaFormAction";
import { getLocalNowParts } from "@/features/shared/datetime";
import { EXPENSE_CATEGORY_LABEL } from "../domain/labels";
import styles from "./ExpenseForm.module.css";
import type { ExpenseFormValuesFragment } from "./expenses.generated";
import {
  HospitalVisitLinkField,
  useLinkableHospitalVisits,
} from "./HospitalVisitLinkField";
import { buildExpensesHref } from "./href";
import type { ExpenseFormState } from "./saveExpense";

type FormAction = (
  state: ExpenseFormState,
  formData: FormData,
) => Promise<ExpenseFormState>;

type ExpenseFormProps = {
  /** 導線になっている猫。送信後の遷移先と、関連する猫の初期値に使う */
  catId: string;
  /** 支出の家。紐付ける通院記録の候補を探すのに使う */
  householdId: string;
  action: FormAction;
  /**
   * 新規作成で写真だけ失敗したときの再送信に使う、更新する関数。
   * 編集フォームでは不要
   */
  updateAction?: (
    recordId: string,
    state: ExpenseFormState,
    formData: FormData,
  ) => Promise<ExpenseFormState>;
  /** 関連付けの選択肢になる猫（支出の家の猫） */
  cats: { id: string; name: string }[];
  expense?: ExpenseFormValuesFragment;
  submitLabel: string;
};

const initialState: ExpenseFormState = {};

const categoryOptions = EXPENSE_CATEGORIES.map((category) => ({
  value: category,
  label: EXPENSE_CATEGORY_LABEL[category],
}));

export function ExpenseForm({
  catId,
  householdId,
  action,
  updateAction,
  cats,
  expense,
  submitLabel,
}: ExpenseFormProps) {
  const [spentDate, setSpentDate] = useState(
    () => expense?.spentDate ?? getLocalNowParts(new Date()).date,
  );
  const [category, setCategory] = useState<ExpenseCategory>(
    expense ? fromGraphqlEnum(expense.category) : "other",
  );
  const [selectedCatIds, setSelectedCatIds] = useState<ReadonlySet<string>>(
    () => new Set(expense?.cats.map(({ id }) => id) ?? [catId]),
  );
  const [selectedHospitalVisitIds, setSelectedHospitalVisitIds] = useState<
    ReadonlySet<string>
  >(() => new Set(expense?.hospitalVisits.map(({ id }) => id)));
  const isHospital = category === "hospital";
  const linkableHospitalVisitsState = useLinkableHospitalVisits({
    householdId,
    date: spentDate,
    expenseId: expense?.id,
    enabled: isHospital,
  });
  // 候補を読み込めていない（読み込み中・失敗）ときに保存すると、紐付けが送信されずに
  // 外れてしまうため保存させない
  const isHospitalVisitsUnavailable =
    isHospital && linkableHospitalVisitsState.status !== "loaded";
  const media = useMediaAttachments({
    initial: toMediaAssetViews(expense?.media ?? []),
  });
  const [state, formAction, isPending] = useMediaFormAction({
    action,
    updateAction: updateAction
      ? (recordId) => updateAction.bind(null, recordId)
      : undefined,
    initialState,
    media,
    redirectTo: buildExpensesHref(catId, {
      ym: spentDate.slice(0, 7),
      scope: "all",
    }),
  });

  const catError = state.fieldErrors?.catIds?.[0];

  return (
    <form action={formAction} className={styles.form}>
      <FormRow>
        <FormField
          name="spentDate"
          label="支出日"
          type="date"
          value={spentDate}
          onChange={setSpentDate}
          errorMessage={state.fieldErrors?.spentDate?.[0]}
          isRequired
        />
        <FormField
          name="amountYen"
          label="金額（円）"
          type="number"
          inputMode="numeric"
          defaultValue={expense?.amountYen?.toString()}
          errorMessage={state.fieldErrors?.amountYen?.[0]}
          isRequired
        />
      </FormRow>

      <Select
        className={styles.select}
        name="category"
        label="カテゴリ"
        options={categoryOptions}
        selectedKey={category}
        onSelectionChange={(key) => setCategory(key as ExpenseCategory)}
        errorMessage={state.fieldErrors?.category?.[0]}
      />

      {isHospital ? (
        <HospitalVisitLinkField
          expenseId={expense?.id}
          spentDate={spentDate}
          visitsState={linkableHospitalVisitsState}
          selectedIds={selectedHospitalVisitIds}
          onChange={(visit, isSelected) => {
            setSelectedHospitalVisitIds((current) =>
              toggleInSet(current, visit.id, isSelected),
            );
            // 通院した猫の支出でもあるため、関連する猫にも追加する
            if (isSelected) {
              setSelectedCatIds((current) =>
                toggleInSet(current, visit.cat.id, true),
              );
            }
          }}
          isDisabled={isPending}
          errorMessage={state.fieldErrors?.hospitalVisitIds?.[0]}
        />
      ) : (expense?.hospitalVisits.length ?? 0) > 0 ? (
        <p className={styles.hint}>
          カテゴリを「病院」以外にして保存すると、通院記録との紐付けは解除されます。
        </p>
      ) : null}

      <FormGroup
        legend="関連するねこ"
        description="複数選択できます。選んだねこのタイムラインに表示され、どのねこも選ばない場合は共通の支出として保存されます。"
        errorMessage={catError}
        isDisabled={isPending}
      >
        {cats.length === 0 ? (
          <p className={styles.hint}>関連付けられるねこがいません。</p>
        ) : (
          <div className={styles.catList}>
            {cats.map((cat) => (
              <Checkbox
                key={cat.id}
                name="catIds"
                value={cat.id}
                isSelected={selectedCatIds.has(cat.id)}
                onChange={(isSelected) =>
                  setSelectedCatIds((current) =>
                    toggleInSet(current, cat.id, isSelected),
                  )
                }
              >
                {cat.name}
              </Checkbox>
            ))}
          </div>
        )}
      </FormGroup>

      <MediaAttachmentField
        controller={media}
        label="レシートなどの写真"
        isDisabled={isPending}
      />

      <Textarea
        name="memo"
        label="メモ"
        rows={3}
        defaultValue={expense?.memo ?? ""}
        errorMessage={state.fieldErrors?.memo?.[0]}
      />

      {state.formError ? (
        <p className={styles.errorMessage} role="alert">
          {state.formError}
        </p>
      ) : null}

      <Button
        type="submit"
        variant="primary"
        isDisabled={isPending || isHospitalVisitsUnavailable}
        leftIcon={TbCheck}
      >
        {isPending ? "保存中..." : submitLabel}
      </Button>
    </form>
  );
}

function toggleInSet(
  current: ReadonlySet<string>,
  value: string,
  include: boolean,
): ReadonlySet<string> {
  if (current.has(value) === include) {
    return current;
  }
  const next = new Set(current);
  if (include) {
    next.add(value);
  } else {
    next.delete(value);
  }
  return next;
}
