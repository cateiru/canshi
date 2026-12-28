"use client";

import {
  type FormEvent,
  startTransition,
  useActionState,
  useState,
} from "react";
import { TbSend } from "react-icons/tb";
import { Alert, addToast, Button, Textarea } from "@/components/ui";
import { INQUIRY_MESSAGE_MAX_LENGTH } from "../domain/schema";
import styles from "./InquiryForm.module.css";
import type { InquiryFormState } from "./submitInquiryMessage";

type InquiryReplyFormProps = {
  /** 続きを送る。送れたら、エラーのない状態を返す */
  action: (formData: FormData) => Promise<InquiryFormState>;
};

const initialState: InquiryFormState = {};

/**
 * お問い合わせの会話に、続きを送るフォーム。送った後も同じページにとどまり、入力欄を空にする
 */
export function InquiryReplyForm({ action }: InquiryReplyFormProps) {
  const [body, setBody] = useState("");
  const [state, formAction, isPending] = useActionState(
    async (_prevState: InquiryFormState, formData: FormData) => {
      const result = await action(formData);
      if (!result.fieldErrors && !result.formError) {
        setBody("");
        addToast({ title: "送信しました", color: "success" });
      }
      return result;
    },
    initialState,
  );

  // `<form action>` で送ると、React は送信後にフォームを reset し、react-aria の入力欄は
  // マウント時の値（空）に戻る。送れなかったときに入力した内容が消えないよう、送信は onSubmit で
  // 受けて action を自分で呼ぶ（`PermissionsForm` と同じ）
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
      <Textarea
        name="body"
        label="続きの内容"
        rows={5}
        value={body}
        onChange={setBody}
        maxLength={INQUIRY_MESSAGE_MAX_LENGTH}
        description={`${INQUIRY_MESSAGE_MAX_LENGTH}文字まで送れます`}
        errorMessage={state.fieldErrors?.body?.[0]}
        isRequired
      />
      <div className={styles.footer}>
        <Button
          type="submit"
          variant="primary"
          leftIcon={TbSend}
          isDisabled={isPending}
        >
          {isPending ? "送信中..." : "送信する"}
        </Button>
      </div>
    </form>
  );
}
