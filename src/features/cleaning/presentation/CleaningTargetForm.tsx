"use client";

import { TbCheck } from "react-icons/tb";
import {
  Button,
  Checkbox,
  FormField,
  Radio,
  RadioGroup,
  Select,
} from "@/components/ui";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { useSubmitActionState } from "@/features/navigation/useSubmitActionState";
import { NOTIFY_TIME_NONE, NOTIFY_TIME_OPTIONS } from "../domain/targetSchema";
import styles from "./CleaningTargetForm.module.css";
import type { CleaningTargetFormValuesFragment } from "./cleaningTargets.generated";
import type { CleaningTargetFormState } from "./saveCleaningTarget";

type CleaningTargetFormProps = {
  action: (
    state: CleaningTargetFormState,
    formData: FormData,
  ) => Promise<CleaningTargetFormState>;
  cleaningTarget?: CleaningTargetFormValuesFragment;
  submitLabel: string;
};

const initialState: CleaningTargetFormState = {};

const notifyTimeOptions = [
  { value: NOTIFY_TIME_NONE, label: "指定しない（18:00）" },
  ...NOTIFY_TIME_OPTIONS.map((time) => ({ value: time, label: time })),
];

export function CleaningTargetForm({
  action,
  cleaningTarget,
  submitLabel,
}: CleaningTargetFormProps) {
  const [state, formAction, isPending] = useSubmitActionState(
    action,
    initialState,
  );

  return (
    <form action={formAction} className={styles.form}>
      <FormField
        name="name"
        label="名前"
        defaultValue={cleaningTarget?.name ?? ""}
        errorMessage={state.fieldErrors?.name?.[0]}
        isRequired
      />

      <FormField
        name="frequencyValue"
        label="頻度"
        type="number"
        inputMode="numeric"
        defaultValue={cleaningTarget?.frequencyValue?.toString() ?? "7"}
        errorMessage={state.fieldErrors?.frequencyValue?.[0]}
        isRequired
      />

      <RadioGroup
        name="frequencyUnit"
        label="頻度の単位"
        defaultValue={
          cleaningTarget
            ? fromGraphqlEnum(cleaningTarget.frequencyUnit)
            : "days"
        }
      >
        <Radio value="days">日</Radio>
        <Radio value="months">ヶ月</Radio>
      </RadioGroup>
      {state.fieldErrors?.frequencyUnit ? (
        <span className={styles.errorMessage}>
          {state.fieldErrors.frequencyUnit[0]}
        </span>
      ) : null}

      <div className={styles.notifyTime}>
        <Select
          name="notifyTime"
          label="通知時刻"
          options={notifyTimeOptions}
          defaultSelectedKey={cleaningTarget?.notifyTime ?? NOTIFY_TIME_NONE}
          errorMessage={state.fieldErrors?.notifyTime?.[0]}
        />
        <p className={styles.description}>
          予定日のこの時刻にお知らせします。「毎日23時」なら頻度を1日にして23:00を選んでください。
        </p>
      </div>

      <Checkbox
        name="isActive"
        defaultSelected={cleaningTarget?.isActive ?? true}
      >
        有効にする
      </Checkbox>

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
