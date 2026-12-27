"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { TbCheck } from "react-icons/tb";
import {
  Button,
  FormField,
  FormRow,
  Select,
  type SelectOption,
  Textarea,
} from "@/components/ui";
import { useGraphqlFetch } from "@/features/graphql/presentation/client/useGraphqlFetch";
import { toMediaAssetViews } from "@/features/media/presentation/graphqlMedia";
import { MediaAttachmentField } from "@/features/media/presentation/MediaAttachmentField";
import { useMediaAttachments } from "@/features/media/presentation/useMediaAttachments";
import { useMediaFormAction } from "@/features/media/presentation/useMediaFormAction";
import { getLocalNowParts } from "@/features/shared/datetime";
import { isNeuterVisitReason } from "../domain/neuterVisit";
import { ExpenseLinkConfirmModal } from "./ExpenseLinkConfirmModal";
import styles from "./HospitalVisitForm.module.css";
import {
  type HospitalVisitFormValuesFragment,
  type LinkableExpenseFragment,
  LinkableExpensesDocument,
} from "./hospitalVisits.generated";
import { hospitalVisitsHref } from "./neuterConfirm";
import type { HospitalVisitFormState } from "./saveHospitalVisit";

type FormAction = (
  state: HospitalVisitFormState,
  formData: FormData,
) => Promise<HospitalVisitFormState>;

type HospitalVisitFormProps = {
  catId: string;
  action: FormAction;
  /**
   * 新規作成でアップロードだけ失敗したときの再送信に使う、編集の保存。
   * 編集フォームでは不要
   */
  updateAction?: (
    recordId: string,
    state: HospitalVisitFormState,
    formData: FormData,
  ) => Promise<HospitalVisitFormState>;
  symptomOptions: SelectOption[];
  /** ねこの家。新規作成で、同じ日の支出記録を探すのに使う。編集フォームでは不要 */
  householdId?: string;
  hospitalVisit?: HospitalVisitFormValuesFragment;
  submitLabel: string;
};

const initialState: HospitalVisitFormState = {};

export function HospitalVisitForm({
  catId,
  action,
  updateAction,
  symptomOptions,
  householdId,
  hospitalVisit,
  submitLabel,
}: HospitalVisitFormProps) {
  const media = useMediaAttachments({
    initial: toMediaAssetViews(hospitalVisit?.media ?? []),
  });
  const isNew = hospitalVisit == null;
  // 病院代の支出記録を、ほかのねこなどの通院記録と共有しているか
  const isExpenseShared =
    (hospitalVisit?.expense?.hospitalVisits.length ?? 0) > 1;
  const fetchLinkableExpenses = useGraphqlFetch(LinkableExpensesDocument);
  const formRef = useRef<HTMLFormElement>(null);
  // 同じ日の「病院」の支出記録と紐付けるかの回答。作成前に受診日を変えたら聞き直す
  const expenseLinkAnswerRef = useRef<{
    visitedDate: string;
    expenseRecordId: string | null;
  } | null>(null);
  const [expenseCandidates, setExpenseCandidates] = useState<{
    visitedDate: string;
    candidates: LinkableExpenseFragment[];
  } | null>(null);
  const [isCheckingExpenses, setIsCheckingExpenses] = useState(false);
  const [state, runFormAction, isPending] = useMediaFormAction({
    action,
    updateAction: updateAction
      ? (recordId) => updateAction.bind(null, recordId)
      : undefined,
    initialState,
    media,
    // 避妊・去勢の通院記録を追加したら、一覧でプロフィールの避妊・去勢を「済」にするかを聞く。
    // 一覧ページは、猫がすでに「済」なら聞かない
    redirectTo: (formData) =>
      hospitalVisitsHref(
        catId,
        isNew && isNeuterVisitReason(String(formData.get("reason") ?? "")),
      ),
  });
  // 通院記録を作成済みか（添付の保存だけ失敗して再送信を待っている状態）。
  // 再送信で入力エラーになると `state.savedRecordId` は消えるため、別に覚えておく
  const isSavedRef = useRef(false);
  useEffect(() => {
    if (state.savedRecordId) isSavedRef.current = true;
  }, [state.savedRecordId]);
  // 紐付ける支出記録が削除されていたら、次の保存で聞き直す
  const linkError = state.fieldErrors?.linkExpenseRecordId;
  useEffect(() => {
    if (linkError) expenseLinkAnswerRef.current = null;
  }, [linkError]);

  const formAction = (formData: FormData) => {
    const answer = expenseLinkAnswerRef.current;
    formData.delete("linkExpenseRecordId");
    // 作成済みなら、受診日を変えていても紐付けた支出記録を送り続ける。
    // 送らないと、病院代が空欄のため紐付けた支出記録が削除されてしまう
    if (
      answer?.expenseRecordId != null &&
      (isSavedRef.current || answer.visitedDate === formData.get("visitedDate"))
    ) {
      formData.set("linkExpenseRecordId", answer.expenseRecordId);
    }
    runFormAction(formData);
  };

  const submitWithAnswer = (
    visitedDate: string,
    expenseRecordId: string | null,
  ) => {
    expenseLinkAnswerRef.current = { visitedDate, expenseRecordId };
    setExpenseCandidates(null);
    formRef.current?.requestSubmit();
  };

  // 新規作成で病院代を入力していないとき、同じ日に「病院」の支出記録があれば
  // 送信を止めて、その支出記録と紐付けるかをモーダルで確認する。作成済みの再送信では聞き直さない
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (!householdId || isSavedRef.current) return;
    const formData = new FormData(event.currentTarget);
    const visitedDate = String(formData.get("visitedDate") ?? "");
    const amount = String(formData.get("expenseAmountYen") ?? "").trim();
    if (
      amount !== "" ||
      visitedDate === "" ||
      expenseLinkAnswerRef.current?.visitedDate === visitedDate
    ) {
      return;
    }
    event.preventDefault();
    setIsCheckingExpenses(true);
    fetchLinkableExpenses({ householdId, date: visitedDate })
      .then(
        ({ linkableExpenses }) => linkableExpenses,
        () => [],
      )
      .then((candidates) => {
        setIsCheckingExpenses(false);
        if (candidates.length === 0) {
          submitWithAnswer(visitedDate, null);
        } else {
          setExpenseCandidates({ visitedDate, candidates });
        }
      });
  };
  // 毎レンダリングで new Date() を評価すると FormField の defaultValue が
  // 再レンダリングのたびに変化し、ユーザーの入力が上書きされてしまうため、
  // マウント時に一度だけ計算して固定する
  const [now] = useState(() => new Date());
  const { date: defaultVisitedDate, time: defaultVisitedTime } = hospitalVisit
    ? { date: hospitalVisit.visitedDate, time: hospitalVisit.visitedTime }
    : getLocalNowParts(now);

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={handleSubmit}
      className={styles.form}
    >
      <FormRow>
        <FormField
          name="visitedDate"
          label="受診日"
          type="date"
          defaultValue={defaultVisitedDate}
          errorMessage={state.fieldErrors?.visitedDate?.[0]}
          isRequired
        />
        <FormField
          name="visitedTime"
          label="受診時刻"
          type="time"
          defaultValue={defaultVisitedTime}
          errorMessage={state.fieldErrors?.visitedTime?.[0]}
          isRequired
        />
      </FormRow>

      <FormField
        name="reason"
        label="受診理由"
        defaultValue={hospitalVisit?.reason}
        errorMessage={state.fieldErrors?.reason?.[0]}
        isRequired
      />

      <FormField
        name="expenseAmountYen"
        label="病院代（円）"
        type="number"
        inputMode="numeric"
        defaultValue={hospitalVisit?.expense?.amountYen.toString() ?? ""}
        errorMessage={state.fieldErrors?.expenseAmountYen?.[0]}
        description={
          isExpenseShared
            ? "ほかの通院記録と共有している支出記録です。金額を変えると共有している通院記録の病院代も変わります。空にすると、この通院記録との紐付けだけを外します。"
            : isNew
              ? "入力するとカテゴリ「病院」の支出記録として保存されます。空欄のまま記録すると、同じ日の「病院」の支出記録と紐付けるかを確認します。"
              : "入力するとカテゴリ「病院」の支出記録として保存されます。空にすると支出記録も削除されます。"
        }
      />

      <Select
        className={styles.select}
        name="symptomId"
        label="関連する症状"
        options={symptomOptions}
        defaultSelectedKey={hospitalVisit?.symptomId ?? ""}
        errorMessage={state.fieldErrors?.symptomId?.[0]}
      />

      <Textarea
        name="diagnosis"
        label="診断・所見"
        rows={3}
        defaultValue={hospitalVisit?.diagnosis ?? ""}
        errorMessage={state.fieldErrors?.diagnosis?.[0]}
      />

      <Textarea
        name="examinationResults"
        label="検査と結果"
        rows={3}
        defaultValue={hospitalVisit?.examinationResults ?? ""}
        errorMessage={state.fieldErrors?.examinationResults?.[0]}
      />

      <Textarea
        name="treatment"
        label="注射・処置"
        rows={3}
        defaultValue={hospitalVisit?.treatment ?? ""}
        errorMessage={state.fieldErrors?.treatment?.[0]}
      />

      <FormRow>
        <FormField
          name="nextVisitDate"
          label="次回受診予定日"
          type="date"
          defaultValue={hospitalVisit?.nextVisitDate ?? ""}
          errorMessage={state.fieldErrors?.nextVisitDate?.[0]}
        />
        <FormField
          name="nextVisitTime"
          label="次回受診予定時刻"
          type="time"
          defaultValue={hospitalVisit?.nextVisitTime ?? ""}
          errorMessage={state.fieldErrors?.nextVisitTime?.[0]}
        />
      </FormRow>

      <MediaAttachmentField
        controller={media}
        label="診療明細などの写真"
        isDisabled={isPending}
      />

      <Textarea
        name="memo"
        label="備考"
        rows={3}
        defaultValue={hospitalVisit?.memo ?? ""}
        errorMessage={state.fieldErrors?.memo?.[0]}
      />

      {state.formError ? (
        <p className={styles.errorMessage}>{state.formError}</p>
      ) : null}

      <Button
        type="submit"
        variant="primary"
        isDisabled={isPending || isCheckingExpenses}
        leftIcon={TbCheck}
      >
        {isPending || isCheckingExpenses ? "保存中..." : submitLabel}
      </Button>

      <ExpenseLinkConfirmModal
        candidates={expenseCandidates?.candidates ?? null}
        onLink={(expenseRecordId) => {
          if (expenseCandidates) {
            submitWithAnswer(expenseCandidates.visitedDate, expenseRecordId);
          }
        }}
        onSkip={() => {
          if (expenseCandidates) {
            submitWithAnswer(expenseCandidates.visitedDate, null);
          }
        }}
        onCancel={() => setExpenseCandidates(null)}
      />
    </form>
  );
}
