"use client";

import { TbCheck } from "react-icons/tb";
import {
  Button,
  FormField,
  FormRow,
  Select,
  type SelectOption,
} from "@/components/ui";
import { toMediaAssetViews } from "@/features/media/presentation/graphqlMedia";
import { MediaAttachmentField } from "@/features/media/presentation/MediaAttachmentField";
import { useMediaAttachments } from "@/features/media/presentation/useMediaAttachments";
import { useMediaFormAction } from "@/features/media/presentation/useMediaFormAction";
import styles from "./MedicationForm.module.css";
import type { MedicationFormValuesFragment } from "./medications.generated";
import type { MedicationFormState } from "./saveMedication";

type FormAction = (
  state: MedicationFormState,
  formData: FormData,
) => Promise<MedicationFormState>;

type MedicationFormProps = {
  catId: string;
  action: FormAction;
  /**
   * 新規作成でアップロードだけ失敗したときの再送信に使う、編集の保存。
   * 編集フォームでは不要
   */
  updateAction?: (
    recordId: string,
    state: MedicationFormState,
    formData: FormData,
  ) => Promise<MedicationFormState>;
  symptomOptions: SelectOption[];
  hospitalVisitOptions: SelectOption[];
  medication?: MedicationFormValuesFragment;
  submitLabel: string;
};

const initialState: MedicationFormState = {};

export function MedicationForm({
  catId,
  action,
  updateAction,
  symptomOptions,
  hospitalVisitOptions,
  medication,
  submitLabel,
}: MedicationFormProps) {
  const media = useMediaAttachments({
    initial: toMediaAssetViews(medication?.media ?? []),
  });
  const [state, formAction, isPending] = useMediaFormAction({
    action,
    updateAction: updateAction
      ? (recordId) => updateAction.bind(null, recordId)
      : undefined,
    initialState,
    media,
    redirectTo: `/cats/${catId}/medications`,
  });

  return (
    <form action={formAction} className={styles.form}>
      <FormField
        name="name"
        label="薬名"
        defaultValue={medication?.name}
        errorMessage={state.fieldErrors?.name?.[0]}
        isRequired
      />

      <FormField
        name="doseAmount"
        label="1回量"
        defaultValue={medication?.doseAmount}
        errorMessage={state.fieldErrors?.doseAmount?.[0]}
        placeholder="1錠、0.5ml など"
        isRequired
      />

      <FormField
        name="dosesPerDay"
        label="1日あたりの回数"
        type="number"
        inputMode="numeric"
        defaultValue={medication?.dosesPerDay?.toString() ?? "1"}
        errorMessage={state.fieldErrors?.dosesPerDay?.[0]}
        isRequired
      />

      <FormRow>
        <FormField
          name="startDate"
          label="服用開始日"
          type="date"
          defaultValue={medication?.startDate}
          errorMessage={state.fieldErrors?.startDate?.[0]}
          isRequired
        />
        <FormField
          name="endDate"
          label="終了予定日"
          type="date"
          defaultValue={medication?.endDate ?? ""}
          errorMessage={state.fieldErrors?.endDate?.[0]}
        />
      </FormRow>

      <Select
        className={styles.select}
        name="symptomId"
        label="関連する症状"
        options={symptomOptions}
        defaultSelectedKey={medication?.symptomId ?? ""}
        errorMessage={state.fieldErrors?.symptomId?.[0]}
      />

      <Select
        className={styles.select}
        name="hospitalVisitId"
        label="処方元の通院記録"
        options={hospitalVisitOptions}
        defaultSelectedKey={medication?.hospitalVisitId ?? ""}
        errorMessage={state.fieldErrors?.hospitalVisitId?.[0]}
      />

      <MediaAttachmentField
        controller={media}
        label="処方箋・薬袋の写真"
        isDisabled={isPending}
      />

      {state.formError ? (
        <p className={styles.errorMessage}>{state.formError}</p>
      ) : null}

      <Button
        type="submit"
        variant="primary"
        isDisabled={isPending}
        leftIcon={TbCheck}
      >
        {isPending ? "保存中..." : submitLabel}
      </Button>
    </form>
  );
}
