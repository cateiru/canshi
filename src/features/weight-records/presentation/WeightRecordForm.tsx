"use client";

import { useState } from "react";
import { TbCheck } from "react-icons/tb";
import {
  Button,
  FormField,
  FormRow,
  Radio,
  RadioGroup,
  Textarea,
} from "@/components/ui";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { useSubmitActionState } from "@/features/navigation/useSubmitActionState";
import { getLocalNowParts } from "@/features/shared/datetime";
import { BcsField } from "./BcsField";
import type { WeightRecordFormState } from "./saveWeightRecord";
import styles from "./WeightRecordForm.module.css";
import type { WeightRecordFormValuesFragment } from "./weightRecords.generated";

type WeightRecordFormProps = {
  action: (
    state: WeightRecordFormState,
    formData: FormData,
  ) => Promise<WeightRecordFormState>;
  weightRecord?: WeightRecordFormValuesFragment;
  submitLabel: string;
};

const initialState: WeightRecordFormState = {};

export function WeightRecordForm({
  action,
  weightRecord,
  submitLabel,
}: WeightRecordFormProps) {
  const [state, formAction, isPending] = useSubmitActionState(
    action,
    initialState,
  );
  const [inputMethod, setInputMethod] = useState<"auto" | "direct">(
    fromGraphqlEnum(weightRecord?.inputMethod ?? "AUTO"),
  );
  const [now] = useState(() => new Date());
  const { date: defaultDate, time: defaultTime } = weightRecord
    ? { date: weightRecord.occurredDate, time: weightRecord.occurredTime }
    : getLocalNowParts(now);

  return (
    <form action={formAction} className={styles.form}>
      <FormRow>
        <FormField
          name="occurredDate"
          label="記録日"
          type="date"
          defaultValue={defaultDate}
          errorMessage={state.fieldErrors?.occurredDate?.[0]}
          isRequired
        />
        <FormField
          name="occurredTime"
          label="記録時刻"
          type="time"
          defaultValue={defaultTime}
          errorMessage={state.fieldErrors?.occurredTime?.[0]}
          isRequired
        />
      </FormRow>

      <RadioGroup
        name="inputMethod"
        label="入力方法"
        value={inputMethod}
        onChange={(value) => setInputMethod(value as "auto" | "direct")}
      >
        <Radio value="auto">人間込みの体重から自動算出</Radio>
        <Radio value="direct">ねこの体重を直接入力</Radio>
      </RadioGroup>

      {inputMethod === "auto" ? (
        <>
          <FormField
            name="combinedWeightKg"
            label="人間を含んだ体重（kg）"
            type="number"
            inputMode="decimal"
            defaultValue={weightRecord?.combinedWeightKg?.toString()}
            errorMessage={state.fieldErrors?.combinedWeightKg?.[0]}
            isRequired
          />
          <FormField
            name="humanWeightKg"
            label="人間だけの体重（kg）"
            type="number"
            inputMode="decimal"
            defaultValue={weightRecord?.humanWeightKg?.toString()}
            errorMessage={state.fieldErrors?.humanWeightKg?.[0]}
            isRequired
          />
        </>
      ) : (
        <FormField
          name="catWeightKg"
          label="ねこの体重（kg）"
          type="number"
          inputMode="decimal"
          defaultValue={weightRecord?.catWeightKg?.toString()}
          errorMessage={state.fieldErrors?.catWeightKg?.[0]}
          isRequired
        />
      )}

      <BcsField
        defaultValue={weightRecord?.bcs}
        errorMessage={state.fieldErrors?.bcs?.[0]}
      />

      <Textarea
        name="memo"
        label="備考"
        rows={3}
        defaultValue={weightRecord?.memo ?? ""}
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
