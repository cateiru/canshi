"use client";

import { useState } from "react";
import { TbCheck } from "react-icons/tb";
import {
  Button,
  Checkbox,
  FormField,
  FormRow,
  Textarea,
} from "@/components/ui";
import { useSubmitActionState } from "@/features/navigation/useSubmitActionState";
import { getLocalNowParts } from "@/features/shared/datetime";
import styles from "./MedicationDoseForm.module.css";
import type { MedicationDoseFormValuesFragment } from "./medicationDoses.generated";
import type { MedicationDoseFormState } from "./saveMedicationDose";

type MedicationDoseFormProps = {
  action: (
    state: MedicationDoseFormState,
    formData: FormData,
  ) => Promise<MedicationDoseFormState>;
  medicationDose?: MedicationDoseFormValuesFragment;
  submitLabel: string;
};

const initialState: MedicationDoseFormState = {};

export function MedicationDoseForm({
  action,
  medicationDose,
  submitLabel,
}: MedicationDoseFormProps) {
  const [state, formAction, isPending] = useSubmitActionState(
    action,
    initialState,
  );
  const [now] = useState(() => new Date());
  const { date: defaultDate, time: defaultTime } = medicationDose
    ? { date: medicationDose.occurredDate, time: medicationDose.occurredTime }
    : getLocalNowParts(now);

  return (
    <form action={formAction} className={styles.form}>
      <FormRow>
        <FormField
          name="occurredDate"
          label="投薬日"
          type="date"
          defaultValue={defaultDate}
          errorMessage={state.fieldErrors?.occurredDate?.[0]}
          isRequired
        />
        <FormField
          name="occurredTime"
          label="投薬時刻"
          type="time"
          defaultValue={defaultTime}
          errorMessage={state.fieldErrors?.occurredTime?.[0]}
          isRequired
        />
      </FormRow>

      <Checkbox
        name="wasAdministered"
        defaultSelected={medicationDose?.wasAdministered ?? true}
      >
        投薬できた
      </Checkbox>

      <Textarea
        name="memo"
        label="備考"
        rows={3}
        defaultValue={medicationDose?.memo ?? ""}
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
