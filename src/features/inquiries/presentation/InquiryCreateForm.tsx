"use client";

import { type FormEvent, startTransition, useState } from "react";
import { TbSend } from "react-icons/tb";
import { Alert, addToast, Button, Textarea } from "@/components/ui";
import { useSubmitActionState } from "@/features/navigation/useSubmitActionState";
import { INQUIRY_MESSAGE_MAX_LENGTH } from "../domain/schema";
import type { CreateInquiryFormState } from "./actions";
import styles from "./InquiryForm.module.css";

type InquiryCreateFormProps = {
  action: (
    state: CreateInquiryFormState,
    formData: FormData,
  ) => Promise<CreateInquiryFormState>;
  /** 最初から入れておく内容（共通のごはん商品のリクエストなど）。ユーザーはそのまま送るか、書き換えて送る */
  defaultBody?: string;
};

const initialState: CreateInquiryFormState = {};

/**
 * お問い合わせを新しく送るフォーム。内容を書く欄だけを置き、メールアドレスなどは聞かない
 * （ログイン中のユーザーのお問い合わせとして保存する）。送ったら会話のページへ移る
 */
export function InquiryCreateForm({
  action,
  defaultBody = "",
}: InquiryCreateFormProps) {
  const [body, setBody] = useState(defaultBody);
  const [state, formAction, isPending] = useSubmitActionState(
    async (prevState: CreateInquiryFormState, formData: FormData) => {
      const result = await action(prevState, formData);
      if (result.redirectTo) {
        addToast({ title: "お問い合わせを送信しました", color: "success" });
      }
      return result;
    },
    initialState,
  );

  // 送れなかったときに入力した内容が消えないよう、送信は onSubmit で受けて action を自分で呼ぶ
  // （`InquiryReplyForm` と同じ）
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
        label="お問い合わせ内容"
        rows={6}
        value={body}
        onChange={setBody}
        maxLength={INQUIRY_MESSAGE_MAX_LENGTH}
        placeholder="困っていること、気づいた不具合、ほしい機能などを書いてください"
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
