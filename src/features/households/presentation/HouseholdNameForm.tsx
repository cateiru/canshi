"use client";

import { type FormEvent, startTransition, useActionState } from "react";
import { Alert, addToast, Button, FormField } from "@/components/ui";
import type { HouseholdNameFormState } from "./actions";
import styles from "./HouseholdNameForm.module.css";

type HouseholdNameFormProps = {
  action: (
    state: HouseholdNameFormState,
    formData: FormData,
  ) => Promise<HouseholdNameFormState>;
  defaultName: string;
};

const initialState: HouseholdNameFormState = {};

/**
 * 家の名前を変えるフォーム。入力欄と保存ボタンを 1 行に並べ、保存後も同じページにとどまり、
 * 保存したことをトーストで知らせる。何を入力する欄かは「基本情報」の見出しと入力済みの名前で
 * 分かるため、ラベルは読み上げ用にだけ残す
 */
export function HouseholdNameForm({
  action,
  defaultName,
}: HouseholdNameFormProps) {
  const [state, formAction, isPending] = useActionState(
    async (prevState: HouseholdNameFormState, formData: FormData) => {
      const result = await action(prevState, formData);
      if (result.message) {
        addToast({ title: result.message, color: "success" });
      }
      return result;
    },
    initialState,
  );

  // `<form action>` で送ると、React は送信後にフォームを reset する。react-aria の入力欄は
  // reset でマウント時の値に戻そうとするため、保存した名前がページを開いたときの名前に
  // 戻って見える（Issue #527 と同じ）。reset されないよう、送信は onSubmit で受けて
  // action を自分で呼ぶ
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
      <div className={styles.row}>
        <FormField
          name="name"
          label="家の名前"
          isLabelHidden
          defaultValue={defaultName}
          errorMessage={state.fieldErrors?.name?.[0]}
          isRequired
          className={styles.field}
        />
        <Button
          type="submit"
          variant="primary"
          isDisabled={isPending}
          className={styles.submit}
        >
          {isPending ? "保存中..." : "保存する"}
        </Button>
      </div>
    </form>
  );
}
