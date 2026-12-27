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
  Textarea,
} from "@/components/ui";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { toMediaAssetViews } from "@/features/media/presentation/graphqlMedia";
import { MediaAttachmentField } from "@/features/media/presentation/MediaAttachmentField";
import { useMediaAttachments } from "@/features/media/presentation/useMediaAttachments";
import { useMediaFormAction } from "@/features/media/presentation/useMediaFormAction";
import { getLocalNowParts } from "@/features/shared/datetime";
import styles from "./PoopRecordForm.module.css";
import type { PoopRecordFormValuesFragment } from "./poopRecords.generated";
import type { PoopRecordFormState } from "./savePoopRecord";

type FormAction = (
  state: PoopRecordFormState,
  formData: FormData,
) => Promise<PoopRecordFormState>;

type PoopRecordFormProps = {
  catId: string;
  action: FormAction;
  /**
   * 新規作成でアップロードだけ失敗したときの再送信に使う、編集の保存。
   * 編集フォームでは不要
   */
  updateAction?: (
    recordId: string,
    state: PoopRecordFormState,
    formData: FormData,
  ) => Promise<PoopRecordFormState>;
  poopRecord?: PoopRecordFormValuesFragment;
  submitLabel: string;
};

const initialState: PoopRecordFormState = {};

export function PoopRecordForm({
  catId,
  action,
  updateAction,
  poopRecord,
  submitLabel,
}: PoopRecordFormProps) {
  const media = useMediaAttachments({
    initial: toMediaAssetViews(poopRecord?.media ?? []),
  });
  const [state, formAction, isPending] = useMediaFormAction({
    action,
    updateAction: updateAction
      ? (recordId) => updateAction.bind(null, recordId)
      : undefined,
    initialState,
    media,
    redirectTo: `/cats/${catId}/poop-records`,
  });
  const [now] = useState(() => new Date());
  const { date: defaultDate, time: defaultTime } = poopRecord
    ? { date: poopRecord.occurredDate, time: poopRecord.occurredTime }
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
        name="consistency"
        label="状態"
        defaultValue={fromGraphqlEnum(poopRecord?.consistency ?? "NORMAL")}
      >
        <Radio value="hard">硬い</Radio>
        <Radio value="normal">ふつう</Radio>
        <Radio value="soft">柔らかい</Radio>
        <Radio value="liquid">液体</Radio>
      </RadioGroup>
      {state.fieldErrors?.consistency ? (
        <span className={styles.errorMessage}>
          {state.fieldErrors.consistency[0]}
        </span>
      ) : null}

      <FormField
        name="amount"
        label="量"
        defaultValue={poopRecord?.amount ?? ""}
        errorMessage={state.fieldErrors?.amount?.[0]}
        placeholder="少なめ／ふつう／多め など"
      />

      <FormField
        name="color"
        label="色"
        defaultValue={poopRecord?.color ?? ""}
        errorMessage={state.fieldErrors?.color?.[0]}
      />

      <Checkbox name="hasBlood" defaultSelected={poopRecord?.hasBlood}>
        血液が混じっていた
      </Checkbox>
      <Checkbox
        name="hasForeignObject"
        defaultSelected={poopRecord?.hasForeignObject}
      >
        異物が混じっていた
      </Checkbox>

      <MediaAttachmentField
        controller={media}
        label="写真"
        isDisabled={isPending}
      />

      <FormField
        name="appetiteNote"
        label="食欲メモ"
        defaultValue={poopRecord?.appetiteNote ?? ""}
        errorMessage={state.fieldErrors?.appetiteNote?.[0]}
      />

      <FormField
        name="energyNote"
        label="元気メモ"
        defaultValue={poopRecord?.energyNote ?? ""}
        errorMessage={state.fieldErrors?.energyNote?.[0]}
      />

      <Textarea
        name="memo"
        label="備考"
        rows={3}
        defaultValue={poopRecord?.memo ?? ""}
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
