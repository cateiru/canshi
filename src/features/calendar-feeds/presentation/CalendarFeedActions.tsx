"use client";

import { useState, useTransition } from "react";
import { TbCopy, TbPlus, TbRefresh } from "react-icons/tb";
import { addToast, Button, FormField, Modal } from "@/components/ui";
import {
  GraphqlRequestError,
  toToastMessage,
} from "@/features/graphql/presentation/client/request";
import { useGraphqlAction } from "@/features/graphql/presentation/client/useGraphqlAction";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import styles from "./CalendarFeedActions.module.css";
import {
  DeleteCalendarFeedDocument,
  IssueCalendarFeedDocument,
} from "./calendarFeed.generated";

type CalendarFeedActionsProps = {
  /** 購読 URL を発行済みか。発行済みなら作り直しと停止、まだなら発行のボタンを出す */
  issued: boolean;
  /** 発行済みかどうかを読み直す */
  reload: () => Promise<void>;
};

type OpenDialog = "regenerate" | "delete" | null;

/**
 * カレンダーの購読 URL の発行・作り直し・停止のボタン。作り直しと停止は確認ダイアログを挟む。
 * 発行・作り直しの後は、URL を表示するダイアログを開く
 */
export function CalendarFeedActions({
  issued,
  reload,
}: CalendarFeedActionsProps) {
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [issuedUrl, setIssuedUrl] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const issueFeed = useGraphqlMutation(IssueCalendarFeedDocument);
  const deleteFeed = useGraphqlAction(DeleteCalendarFeedDocument, reload);

  const handleIssue = () => {
    startTransition(async () => {
      try {
        const { issueCalendarFeed } = await issueFeed({});
        setIssuedUrl(issueCalendarFeed.url);
      } catch (error) {
        if (!(error instanceof GraphqlRequestError)) {
          throw error;
        }
        addToast({ title: toToastMessage(error), color: "error" });
      }
      setDialog(null);
    });
  };

  const handleDelete = () => {
    startTransition(async () => {
      const isDeleted = await deleteFeed({});
      setDialog(null);
      if (isDeleted) {
        addToast({
          title: "カレンダーとの連携を停止しました",
          color: "success",
        });
      }
    });
  };

  return (
    <>
      <div className={styles.actions}>
        {issued ? (
          <>
            <Button
              leftIcon={TbRefresh}
              aria-haspopup="dialog"
              onPress={() => setDialog("regenerate")}
            >
              URL を作り直す
            </Button>
            <Button aria-haspopup="dialog" onPress={() => setDialog("delete")}>
              停止する
            </Button>
          </>
        ) : (
          <Button
            variant="primary"
            leftIcon={TbPlus}
            isDisabled={isPending}
            onPress={handleIssue}
          >
            {isPending ? "処理中..." : "URL を発行する"}
          </Button>
        )}
      </div>

      <Modal
        open={dialog === "regenerate"}
        title="URL を作り直しますか？"
        onClose={() => setDialog(null)}
      >
        <p>
          新しい URL を発行します。今の URL
          は使えなくなるため、カレンダーアプリに新しい URL
          を登録し直してください。
        </p>
        <div className={styles.dialogActions}>
          <Button
            variant="primary"
            isDisabled={isPending}
            onPress={handleIssue}
          >
            {isPending ? "処理中..." : "作り直す"}
          </Button>
          <Button variant="secondary" onPress={() => setDialog(null)}>
            キャンセル
          </Button>
        </div>
      </Modal>

      <Modal
        open={dialog === "delete"}
        title="カレンダーとの連携を停止しますか？"
        onClose={() => setDialog(null)}
      >
        <p>
          URL
          を削除し、カレンダーアプリから予定を読めないようにします。すでにカレンダーアプリに表示されている予定は、アプリで購読を削除するまで残ることがあります。
        </p>
        <div className={styles.dialogActions}>
          <Button
            variant="danger"
            isDisabled={isPending}
            onPress={handleDelete}
          >
            {isPending ? "処理中..." : "停止する"}
          </Button>
          <Button variant="secondary" onPress={() => setDialog(null)}>
            キャンセル
          </Button>
        </div>
      </Modal>

      {issuedUrl != null ? (
        <IssuedCalendarFeedModal
          url={issuedUrl}
          onClose={() => setIssuedUrl(null)}
        />
      ) : null}
    </>
  );
}

type IssuedCalendarFeedModalProps = {
  url: string;
  onClose: () => void;
};

/**
 * 発行した購読 URL を表示するダイアログ。DB にはトークンのハッシュしか残らないため、
 * 閉じると URL は表示し直せない
 */
function IssuedCalendarFeedModal({
  url,
  onClose,
}: IssuedCalendarFeedModalProps) {
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      addToast({ title: "URL をコピーしました", color: "success" });
    } catch {
      addToast({
        title: "コピーできませんでした。URL を選択してコピーしてください",
        color: "error",
      });
    }
  };

  return (
    <Modal open title="URL を発行しました" onClose={onClose}>
      <div className={styles.body}>
        <FormField
          label="カレンダーの URL"
          value={url}
          isReadOnly
          description="Google カレンダーや iPhone のカレンダーなどの「URL で追加」に登録してください。"
          onFocus={(event) => {
            if (event.target instanceof HTMLInputElement) {
              event.target.select();
            }
          }}
        />
        <p className={styles.warning}>
          この画面を閉じると、URL は表示し直せません。URL
          を知っている人は、ねこの予定を見られます。ほかの人に見せないでください。わからなくなったときや、漏れたおそれのあるときは、URL
          を作り直してください。
        </p>
        <div className={styles.dialogActions}>
          <Button variant="primary" leftIcon={TbCopy} onPress={handleCopy}>
            コピーする
          </Button>
        </div>
      </div>
    </Modal>
  );
}
