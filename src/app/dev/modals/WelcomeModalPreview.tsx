"use client";

import { useState } from "react";
import { Alert, Button } from "@/components/ui";
import {
  householdInvitationPath,
  householdInvitationTokenFromUrl,
} from "@/features/households/domain/household";
import { INVALID_INVITATION_URL_MESSAGE } from "@/features/tour/domain/tour";
import {
  InvitedWelcomeModalView,
  WelcomeModalView,
} from "@/features/tour/presentation/WelcomeModal";
import styles from "./page.module.css";

/** 開いているウェルカムモーダル。招待 URL を持っているかを聞くものか、招待 URL から登録したときのお礼だけのものか */
type OpenedWelcome = { kind: "choice" | "invited"; key: number };

/**
 * はじめてログインしたときのウェルカムモーダル。本物は選んだあとに Cookie を書き換えてページを移るが、
 * ここでは選んだ結果を表示するだけにする（開発用のユーザーではじめてガイドがはじまらないように）
 */
export function WelcomeModalPreview() {
  // 閉じたあとにもう一度開いたとき、選択の画面・紙吹雪から始め直すため、開くたびに key を変える
  const [opened, setOpened] = useState<OpenedWelcome | null>(null);
  const [result, setResult] = useState<string>();

  const open = (kind: OpenedWelcome["kind"]) => {
    setResult(undefined);
    setOpened((prev) => ({ kind, key: (prev?.key ?? 0) + 1 }));
  };

  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>ウェルカムモーダル</h2>
      <p className={styles.description}>
        はじめてログインしたときに開くモーダルです。「もっていない」と、正しい形の招待URLの「適用」は、モーダルを閉じて結果を表示します。招待URLを開いてからはじめてログインしたときは、招待URLを持っているかを聞かず、お礼だけのモーダルを開きます。
      </p>
      <div className={styles.buttons}>
        <Button onPress={() => open("choice")}>ウェルカムモーダルを開く</Button>
        <Button onPress={() => open("invited")}>
          ウェルカムモーダル（招待URLから登録したとき）を開く
        </Button>
      </div>
      {result ? (
        <Alert color="success" role="status">
          {result}
        </Alert>
      ) : null}

      {opened?.kind === "choice" ? (
        <WelcomeModalView
          key={opened.key}
          onSkip={async () => {
            setOpened(null);
            setResult(
              "「もっていない」を選びました。本物では、ねこ一覧へ移ってはじめてガイドをはじめます。",
            );
          }}
          onApply={async (invitationUrl) => {
            const token = householdInvitationTokenFromUrl(invitationUrl);
            if (!token) {
              return { error: INVALID_INVITATION_URL_MESSAGE };
            }
            setOpened(null);
            setResult(
              `招待URLを適用しました。本物では ${householdInvitationPath(token)} へ移ります。`,
            );
          }}
        />
      ) : opened?.kind === "invited" ? (
        <InvitedWelcomeModalView
          key={opened.key}
          onClose={async () => {
            setOpened(null);
            setResult(
              "お礼のモーダルを閉じました。本物では、招待のページのままで、はじめてガイドははじめません。",
            );
          }}
        />
      ) : null}
    </section>
  );
}
