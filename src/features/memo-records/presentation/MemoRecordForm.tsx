import { useState } from "react";
import { TbCheck } from "react-icons/tb";
import {
  Button,
  Checkbox,
  FormField,
  FormRow,
  TagInput,
  Textarea,
} from "@/components/ui";
import { MEMO_LABEL_NAME_MAX_LENGTH } from "@/domain/memo-records/labelSchema";
import type { MemoLabelView } from "@/domain/memo-records/memoLabel";
import { toMediaAssetViews } from "@/features/media/presentation/graphqlMedia";
import { MediaAttachmentField } from "@/features/media/presentation/MediaAttachmentField";
import { useMediaAttachments } from "@/features/media/presentation/useMediaAttachments";
import { useMediaFormAction } from "@/features/media/presentation/useMediaFormAction";
import { getLocalNowParts } from "@/features/shared/datetime";
import styles from "./MemoRecordForm.module.css";
import type { MemoRecordFormValuesFragment } from "./memoRecords.generated";
import type { MemoRecordFormState } from "./saveMemoRecord";

type FormAction = (
  state: MemoRecordFormState,
  formData: FormData,
) => Promise<MemoRecordFormState>;

type MemoRecordFormProps = {
  catId: string;
  action: FormAction;
  /**
   * 新規作成で画像だけ失敗したときの再送信に使う、更新する関数。
   * 編集フォームでは不要
   */
  updateAction?: (
    recordId: string,
    state: MemoRecordFormState,
    formData: FormData,
  ) => Promise<MemoRecordFormState>;
  memoRecord?: MemoRecordFormValuesFragment;
  /** 入力の候補にするラベル（猫の家のラベル） */
  householdLabels: MemoLabelView[];
  submitLabel: string;
};

const initialState: MemoRecordFormState = {};

export function MemoRecordForm({
  catId,
  action,
  updateAction,
  memoRecord,
  householdLabels,
  submitLabel,
}: MemoRecordFormProps) {
  const media = useMediaAttachments({
    initial: toMediaAssetViews(memoRecord?.media ?? []),
  });
  const [state, formAction, isPending] = useMediaFormAction({
    action,
    updateAction: updateAction
      ? (recordId) => updateAction.bind(null, recordId)
      : undefined,
    initialState,
    media,
    redirectTo: `/cats/${catId}/memo-records`,
  });
  const [now] = useState(() => new Date());
  // 追加するときは、ほかの記録と同じく今の日時を残す状態から始める
  const [hasDate, setHasDate] = useState(
    memoRecord ? memoRecord.recordedDate != null : true,
  );
  // 日付を残さないメモを編集して日付を残すときは、今の日時から始める
  const { date: nowDate, time: nowTime } = getLocalNowParts(now);
  const defaultDate = memoRecord?.recordedDate ?? nowDate;
  const defaultTime = memoRecord?.recordedTime ?? nowTime;

  const initialLabels = memoRecord?.labels ?? [];
  const [labelNames, setLabelNames] = useState<string[]>(() =>
    initialLabels.map(({ name }) => name),
  );
  const labelIdByName = new Map(
    [...householdLabels, ...initialLabels].map(({ id, name }) => [name, id]),
  );

  return (
    <form action={formAction} className={styles.form}>
      <Textarea
        name="content"
        label="メモ"
        rows={6}
        defaultValue={memoRecord?.content ?? ""}
        errorMessage={state.fieldErrors?.content?.[0]}
        isRequired
      />

      {/*
       * 付け外しは状態で持ち、hidden の input で送るため、フォームのリセットで消えない。
       * 開いている間にほかの画面で名前を変えられても元のラベルが付くよう、既存のラベルは ID も送る
       */}
      <TagInput
        label="ラベル"
        name="labels"
        getFormValue={(name) =>
          JSON.stringify({ id: labelIdByName.get(name) ?? null, name })
        }
        value={labelNames}
        onChange={setLabelNames}
        suggestions={householdLabels.map(({ name }) => name)}
        placeholder="入力して追加"
        maxLength={MEMO_LABEL_NAME_MAX_LENGTH}
        description="入力して Enter を押すか、候補から選ぶと追加できます。"
        errorMessage={state.fieldErrors?.labels?.[0]}
        isDisabled={isPending}
      />

      <MediaAttachmentField
        controller={media}
        label="画像"
        isDisabled={isPending}
      />

      <Checkbox name="hasDate" isSelected={hasDate} onChange={setHasDate}>
        日付を残す
      </Checkbox>

      {hasDate ? (
        <FormRow>
          <FormField
            name="recordedDate"
            label="日付"
            type="date"
            defaultValue={defaultDate}
            errorMessage={state.fieldErrors?.recordedDate?.[0]}
            isRequired
          />
          <FormField
            name="recordedTime"
            label="時刻"
            type="time"
            defaultValue={defaultTime}
            errorMessage={state.fieldErrors?.recordedTime?.[0]}
            isRequired
          />
        </FormRow>
      ) : (
        <p className={styles.note}>
          日付を残さないメモは、タイムラインには表示されません。
        </p>
      )}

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
