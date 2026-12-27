"use client";

import {
  type FormEvent,
  startTransition,
  useActionState,
  useState,
} from "react";
import { TbDeviceFloppy, TbPlus } from "react-icons/tb";
import { Alert, addToast, Button, Checkbox, Select } from "@/components/ui";
import type { FeedingSchedule } from "@/db/schema";
import { NOTIFY_TIME_OPTIONS } from "@/features/cleaning/domain/targetSchema";
import styles from "./FeedingScheduleForm.module.css";
import type { FeedingScheduleFormState } from "./saveFeedingSchedule";

type FeedingScheduleFormProps = {
  action: (
    state: FeedingScheduleFormState,
    formData: FormData,
  ) => Promise<FeedingScheduleFormState>;
  /** 指定したときは、そのごはんの時間の通知の設定を編集する。省略したときは時刻を選んで追加する */
  schedule?: Pick<
    FeedingSchedule,
    "time" | "notifyAtTime" | "remindIfNotRecorded"
  >;
};

const initialState: FeedingScheduleFormState = {};

/** 追加のフォームで、はじめに選んでおく時刻 */
const DEFAULT_TIME = "07:00";

const timeOptions = NOTIFY_TIME_OPTIONS.map((time) => ({
  value: time,
  label: time,
}));

/**
 * ごはんの時間の追加と、通知の設定の編集に使うフォーム。保存後も同じページにとどまり、
 * 保存したことをトーストで知らせる。追加したあとは、続けて追加できるよう入力を初期の値に戻し、
 * 編集したあとは、保存したチェックの状態のまま表示する
 */
export function FeedingScheduleForm({
  action,
  schedule,
}: FeedingScheduleFormProps) {
  const isNew = schedule == null;
  const [time, setTime] = useState(DEFAULT_TIME);
  // 触るまでは、読み直して変わった設定をそのまま表示する
  const [notifyAtTime, setNotifyAtTime] = useState<boolean>();
  const [remindIfNotRecorded, setRemindIfNotRecorded] = useState<boolean>();
  const [state, formAction, isPending] = useActionState(
    async (prevState: FeedingScheduleFormState, formData: FormData) => {
      const result = await action(prevState, formData);
      if (result.message) {
        addToast({ title: result.message, color: "success" });
        if (isNew) {
          // 続けて追加できるよう、入力を初期の値に戻す
          setTime(DEFAULT_TIME);
          setNotifyAtTime(undefined);
          setRemindIfNotRecorded(undefined);
        }
      }
      return result;
    },
    initialState,
  );

  // `<form action>` で送ると、React は画面の読み直しまで終わった後にフォームを reset する。保存した
  // チェックがページを開いたときの状態に戻って見えたり（Issue #527）、追加した後に続けて選んだ時刻が
  // 初期の値に戻ったりするため、reset されないよう、送信は onSubmit で受けて action を自分で呼ぶ
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => {
      formAction(formData);
    });
  };

  return (
    <form onSubmit={handleSubmit} className={styles.form}>
      {state.formError ? <Alert color="error">{state.formError}</Alert> : null}
      {isNew ? (
        <Select
          name="time"
          label="時刻（日本時間）"
          options={timeOptions}
          selectedKey={time}
          onSelectionChange={(key) => setTime(String(key))}
          errorMessage={state.fieldErrors?.time?.[0]}
          isRequired
        />
      ) : null}
      <fieldset className={styles.checkboxes}>
        <legend className={styles.legend}>お知らせの設定</legend>
        <Checkbox
          name="notifyAtTime"
          isSelected={notifyAtTime ?? schedule?.notifyAtTime ?? true}
          onChange={setNotifyAtTime}
        >
          時間になったら通知する
        </Checkbox>
        <Checkbox
          name="remindIfNotRecorded"
          isSelected={
            remindIfNotRecorded ?? schedule?.remindIfNotRecorded ?? true
          }
          onChange={setRemindIfNotRecorded}
        >
          記録がないときに確認の通知をする
        </Checkbox>
      </fieldset>
      <div className={styles.footer}>
        <Button
          type="submit"
          variant="primary"
          isDisabled={isPending}
          leftIcon={isNew ? TbPlus : TbDeviceFloppy}
        >
          {isPending ? "保存中..." : isNew ? "追加する" : "保存する"}
        </Button>
      </div>
    </form>
  );
}
