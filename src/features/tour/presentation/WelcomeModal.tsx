"use client";

import { type FormEvent, useState } from "react";
import { TbArrowRight } from "react-icons/tb";
import { BurstConfetti, Button, FormField, Modal } from "@/components/ui";
import {
  householdInvitationPath,
  householdInvitationTokenFromUrl,
} from "@/features/households/domain/household";
import { usePathname, useRouter } from "@/features/navigation/router";
import {
  INVALID_INVITATION_URL_MESSAGE,
  isWelcomeHiddenPath,
  TOUR_STEPS,
  TOUR_WELCOME,
  TOUR_WELCOME_INVITED,
} from "../domain/tour";
import { writeTourState } from "./tourState";
import styles from "./WelcomeModal.module.css";

type WelcomeStep = "choice" | "invitation";

type WelcomeModalProps = {
  /** はじめてログインしたユーザー（ログイン中のユーザー）の ID */
  userId: string;
};

/**
 * はじめてログインしたユーザーに出すウェルカムモーダル。紙吹雪でお祝いし、招待 URL を持っているかを聞く。
 * 持っていれば入力した招待 URL のページへ、持っていなければモーダルを閉じてねこ一覧ではじめてガイドをはじめる。
 * どちらかを選ぶまで閉じない
 */
export function WelcomeModal({ userId }: WelcomeModalProps) {
  const pathname = usePathname();
  const router = useRouter();

  // 招待のページなど、ほかの操作の途中の画面では出さない（はじめてガイドのパネルと同じ）
  if (isWelcomeHiddenPath(TOUR_WELCOME, pathname)) {
    return null;
  }

  return (
    <WelcomeModalView
      onSkip={() => {
        writeTourState(userId, TOUR_STEPS[0]);
        router.push("/cats");
      }}
      onApply={(invitationUrl) => {
        const token = householdInvitationTokenFromUrl(invitationUrl);
        if (!token) {
          return INVALID_INVITATION_URL_MESSAGE;
        }
        // 招待された家に参加するため、はじめてガイドははじめない
        writeTourState(userId, null);
        router.push(householdInvitationPath(token));
      }}
    />
  );
}

type WelcomeModalViewProps = {
  /** 「もっていない」を選んだとき */
  onSkip: () => void;
  /** 招待 URL を「適用」したとき。適用できなければ、その理由を返す */
  onApply: (invitationUrl: string) => string | undefined;
};

/**
 * ウェルカムモーダルの見た目と操作。選んだあとの処理は受け取り、Cookie もページの位置も見ない。
 * 開発用ページ（`/dev/modals`）で、ログインの状態に関わらず表示を確かめるためにも使う
 */
export function WelcomeModalView({ onSkip, onApply }: WelcomeModalViewProps) {
  const [step, setStep] = useState<WelcomeStep>("choice");
  const [invitationUrl, setInvitationUrl] = useState("");
  const [error, setError] = useState<string>();

  // エラーのときは、入力を残したままエラーを出す
  const apply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(onApply(invitationUrl));
  };

  return (
    <>
      <BurstConfetti />
      <Modal
        open
        isDismissable={false}
        // 招待 URL の入力画面では、右上の ✕ で「もっているか」の選択に戻る
        closeButtonLabel={step === "invitation" ? "閉じる" : undefined}
        onClose={() => setStep("choice")}
        title={
          step === "choice"
            ? "アカウントを作成いただきありがとうございます！"
            : "もっている招待URLを入力してください"
        }
      >
        {step === "choice" ? (
          <div className={styles.body}>
            <p>とつぜんですが、招待URLはお持ちですか？</p>
            <div className={styles.choices}>
              <Button
                variant="secondary"
                rightIcon={TbArrowRight}
                className={styles.choice}
                onPress={() => setStep("invitation")}
              >
                もっている
              </Button>
              <Button
                variant="secondary"
                rightIcon={TbArrowRight}
                className={styles.choice}
                onPress={onSkip}
              >
                もっていない
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={apply} className={styles.body}>
            <FormField
              name="invitationUrl"
              label="招待URL"
              inputMode="url"
              autoComplete="off"
              placeholder="https://…/invitations/…"
              value={invitationUrl}
              onChange={(value) => {
                setInvitationUrl(value);
                // 入力し直したらエラーを消す。エラーを出したままだと、入力欄が無効のまま
                // （ブラウザの入力検証で）送信できない
                setError(undefined);
              }}
              errorMessage={error}
              isRequired
              autoFocus
            />
            <Button type="submit" variant="primary" className={styles.submit}>
              適用
            </Button>
          </form>
        )}
      </Modal>
    </>
  );
}

/**
 * 招待 URL を開いてからはじめてログインしたユーザーに出す、お礼だけのウェルカムモーダル。
 * 招待された家に参加するため、招待 URL を持っているかは聞かない。ログインしたあとに移る招待のページで出し、
 * 閉じると招待のページの操作（「参加する」）に進める。閉じてもはじめてガイドははじめない
 */
export function InvitedWelcomeModal({ userId }: WelcomeModalProps) {
  const pathname = usePathname();

  // ログイン・AI との接続の許可の途中では出さない。招待のページでは出す
  if (isWelcomeHiddenPath(TOUR_WELCOME_INVITED, pathname)) {
    return null;
  }

  return (
    <InvitedWelcomeModalView onClose={() => writeTourState(userId, null)} />
  );
}

type InvitedWelcomeModalViewProps = {
  onClose: () => void;
};

/**
 * お礼だけのウェルカムモーダルの見た目と操作。右上の ✕（と、外側を押す・Escape キー）で閉じる。
 * 開発用ページ（`/dev/modals`）で、ログインの状態に関わらず表示を確かめるためにも使う
 */
export function InvitedWelcomeModalView({
  onClose,
}: InvitedWelcomeModalViewProps) {
  return (
    <>
      <BurstConfetti />
      <Modal
        open
        onClose={onClose}
        title="アカウントを作成いただきありがとうございます！"
      />
    </>
  );
}
