"use client";

import { useState } from "react";
import { TbCheck } from "react-icons/tb";
import {
  Button,
  Checkbox,
  FormField,
  FormRow,
  Radio,
  RadioGroup,
  Select,
  Textarea,
} from "@/components/ui";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { useSubmitActionState } from "@/features/navigation/useSubmitActionState";
import { getLocalNowParts } from "@/features/shared/datetime";
import type { WaterRecordFormState } from "./saveWaterRecord";
import styles from "./WaterRecordForm.module.css";
import type { WaterRecordFormValuesFragment } from "./waterRecords.generated";

type WaterRecordFormProps = {
  action: (
    state: WaterRecordFormState,
    formData: FormData,
  ) => Promise<WaterRecordFormState>;
  waterRecord?: WaterRecordFormValuesFragment;
  submitLabel: string;
};

const initialState: WaterRecordFormState = {};

const SUBJECTIVE_AMOUNT_OPTIONS = [
  { value: "", label: "未選択" },
  { value: "more", label: "多い" },
  { value: "usual", label: "いつも通り" },
  { value: "less", label: "少ない" },
];

export function WaterRecordForm({
  action,
  waterRecord,
  submitLabel,
}: WaterRecordFormProps) {
  const [state, formAction, isPending] = useSubmitActionState(
    action,
    initialState,
  );
  const [now] = useState(() => new Date());
  const { date: defaultDate, time: defaultTime } = waterRecord
    ? { date: waterRecord.occurredDate, time: waterRecord.occurredTime }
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
        name="measurementMethod"
        label="測定方法"
        defaultValue={fromGraphqlEnum(
          waterRecord?.measurementMethod ?? "MEASURING_CUP",
        )}
      >
        <Radio value="measuring_cup">計量カップ</Radio>
        <Radio value="scale">秤</Radio>
        <Radio value="visual">目視</Radio>
      </RadioGroup>
      {state.fieldErrors?.measurementMethod ? (
        <span className={styles.errorMessage}>
          {state.fieldErrors.measurementMethod[0]}
        </span>
      ) : null}

      <FormRow>
        <FormField
          name="suppliedAmountMl"
          label="給水量（ml）"
          type="number"
          inputMode="decimal"
          defaultValue={waterRecord?.suppliedAmountMl?.toString()}
          errorMessage={state.fieldErrors?.suppliedAmountMl?.[0]}
          isRequired
        />
        <FormField
          name="remainingAmountMl"
          label="残量（ml）"
          type="number"
          inputMode="decimal"
          defaultValue={waterRecord?.remainingAmountMl?.toString() ?? ""}
          errorMessage={state.fieldErrors?.remainingAmountMl?.[0]}
        />
      </FormRow>

      <Checkbox name="hasSpill" defaultSelected={waterRecord?.hasSpill}>
        こぼれがあった
      </Checkbox>
      <Checkbox
        name="wasWaterChanged"
        defaultSelected={waterRecord?.wasWaterChanged}
      >
        水を交換した
      </Checkbox>

      <Select
        className={styles.select}
        name="subjectiveAmount"
        label="主観評価"
        defaultSelectedKey={fromGraphqlEnum(
          waterRecord?.subjectiveAmount ?? "",
        )}
        options={SUBJECTIVE_AMOUNT_OPTIONS}
        errorMessage={state.fieldErrors?.subjectiveAmount?.[0]}
      />

      <Textarea
        name="memo"
        label="備考"
        rows={3}
        defaultValue={waterRecord?.memo ?? ""}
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
