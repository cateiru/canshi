"use client";

import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { type FormEvent, startTransition, useActionState } from "react";
import {
  TbCake,
  TbCheck,
  TbScale,
  TbSpray,
  TbThermometer,
  TbWash,
} from "react-icons/tb";
import { Button, Checkbox, FormField } from "@/components/ui";
import { Surface } from "@/features/shared/Surface";
import styles from "./NotificationSettingsForm.module.css";
import type { CatNotificationSettingsFieldsFragment } from "./notificationSettings.generated";
import {
  cleaningEnabledFieldName,
  type NotificationSettingsFormState,
} from "./saveNotificationSettings";

type NotificationSettingsFormProps = {
  action: (formData: FormData) => Promise<NotificationSettingsFormState>;
  settings: CatNotificationSettingsFieldsFragment;
};

const initialState: NotificationSettingsFormState = {};

export function NotificationSettingsForm({
  action,
  settings,
}: NotificationSettingsFormProps) {
  const [state, formAction, isPending] = useActionState(
    (_prevState: NotificationSettingsFormState, formData: FormData) =>
      action(formData),
    initialState,
  );

  // 保存した後も同じ画面にとどまる。`<form action>` で送ると、React が送信後にフォームを reset し、入力した値が
  // 開いたときの値に戻って見えるため、onSubmit で受けて自分で送る
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  };

  return (
    <form onSubmit={handleSubmit} className={styles.form}>
      <Surface
        title="誕生日"
        icon={<ScaledIcon icon={TbCake} aria-hidden="true" size={20} />}
        gap="sm"
      >
        <Checkbox
          name="birthdayYearlyEnabled"
          defaultSelected={settings.birthdayYearlyEnabled}
        >
          年ごとの誕生日を通知する
        </Checkbox>
        <Checkbox
          name="birthdayHalfYearEnabled"
          defaultSelected={settings.birthdayHalfYearEnabled}
        >
          半年ごとの節目を通知する
        </Checkbox>
        <Checkbox
          name="daysMilestoneEnabled"
          defaultSelected={settings.daysMilestoneEnabled}
        >
          生後100日ごとの節目を通知する
        </Checkbox>
      </Surface>

      <Surface
        title="シャンプー"
        icon={<ScaledIcon icon={TbWash} aria-hidden="true" size={20} />}
        gap="sm"
      >
        <Checkbox
          name="shampooElapsedEnabled"
          defaultSelected={settings.shampooElapsedEnabled}
        >
          シャンプー経過の通知を有効にする
        </Checkbox>
        <FormField
          name="shampooElapsedMonths"
          label="経過月数"
          type="number"
          inputMode="numeric"
          defaultValue={settings.shampooElapsedMonths.toString()}
          errorMessage={state.fieldErrors?.shampooElapsedMonths?.[0]}
          isRequired
        />
      </Surface>

      <Surface
        title="体重測定"
        icon={<ScaledIcon icon={TbScale} aria-hidden="true" size={20} />}
        gap="sm"
      >
        <Checkbox
          name="weightMeasurementEnabled"
          defaultSelected={settings.weightMeasurementEnabled}
        >
          体重測定の提案を有効にする
        </Checkbox>
        <FormField
          name="weightMeasurementDays"
          label="経過日数"
          type="number"
          inputMode="numeric"
          defaultValue={settings.weightMeasurementDays.toString()}
          errorMessage={state.fieldErrors?.weightMeasurementDays?.[0]}
          isRequired
        />
      </Surface>

      <Surface
        title="症状"
        icon={<ScaledIcon icon={TbThermometer} aria-hidden="true" size={20} />}
        gap="sm"
      >
        <Checkbox
          name="symptomOngoingEnabled"
          defaultSelected={settings.symptomOngoingEnabled}
        >
          1ヶ月以上解消していない症状を確認する
        </Checkbox>
      </Surface>

      {settings.cleaningTargets.length > 0 ? (
        <Surface
          title="掃除"
          icon={<ScaledIcon icon={TbSpray} aria-hidden="true" size={20} />}
          gap="sm"
        >
          {settings.cleaningTargets.map(({ cleaningTarget, enabled }) => (
            <Checkbox
              key={cleaningTarget.id}
              name={cleaningEnabledFieldName(cleaningTarget.id)}
              defaultSelected={enabled}
            >
              {cleaningTarget.name}の通知を有効にする
            </Checkbox>
          ))}
        </Surface>
      ) : null}

      {state.formError ? (
        <p className={styles.errorMessage}>{state.formError}</p>
      ) : null}

      <Button
        type="submit"
        variant="primary"
        isDisabled={isPending}
        leftIcon={TbCheck}
      >
        {isPending ? "保存中..." : "保存する"}
      </Button>
    </form>
  );
}
