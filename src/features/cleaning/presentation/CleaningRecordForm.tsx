"use client";

import { useState } from "react";
import { TbCheck } from "react-icons/tb";
import { Button, FormField, FormRow, Textarea } from "@/components/ui";
import { useSubmitActionState } from "@/features/navigation/useSubmitActionState";
import { getLocalNowParts } from "@/features/shared/datetime";
import styles from "./CleaningRecordForm.module.css";
import type { CleaningRecordFormValuesFragment } from "./cleaningRecords.generated";
import type { CleaningRecordFormState } from "./saveCleaningRecord";

type CleaningRecordFormProps = {
  action: (
    state: CleaningRecordFormState,
    formData: FormData,
  ) => Promise<CleaningRecordFormState>;
  cleaningRecord?: CleaningRecordFormValuesFragment;
  submitLabel: string;
};

const initialState: CleaningRecordFormState = {};

export function CleaningRecordForm({
  action,
  cleaningRecord,
  submitLabel,
}: CleaningRecordFormProps) {
  const [state, formAction, isPending] = useSubmitActionState(
    action,
    initialState,
  );
  const [now] = useState(() => new Date());
  const { date: nowDate, time: nowTime } = getLocalNowParts(now);

  return (
    <form action={formAction} className={styles.form}>
      <FormRow>
        <FormField
          name="performedDate"
          label="実施日"
          type="date"
          defaultValue={cleaningRecord?.performedDate ?? nowDate}
          errorMessage={state.fieldErrors?.performedDate?.[0]}
          isRequired
        />
        <FormField
          name="performedTime"
          label="実施時刻"
          type="time"
          defaultValue={cleaningRecord?.performedTime ?? nowTime}
          errorMessage={state.fieldErrors?.performedTime?.[0]}
          isRequired
        />
      </FormRow>

      <Textarea
        name="memo"
        label="備考"
        rows={3}
        defaultValue={cleaningRecord?.memo ?? ""}
        errorMessage={state.fieldErrors?.memo?.[0]}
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
