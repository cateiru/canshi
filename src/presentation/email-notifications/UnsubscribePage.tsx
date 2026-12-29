import { NotificationSettingsIcon } from "@canshi/shared/ui/RecordIcons";
import { useCallback, useEffect, useState } from "react";
import { Alert, addToast, Button, ButtonLink } from "@/components/ui";
import { NOTIFICATION_SETTINGS_PATH } from "@/domain/email-notifications/defaults";
import {
  oneClickUnsubscribePath,
  type UnsubscribeStatus,
  unsubscribeStatusPath,
} from "@/domain/email-notifications/unsubscribe";
import { RecordPageHeading } from "@/presentation/shared/RecordPageHeading";
import { Surface } from "@/presentation/shared/Surface";
import styles from "./UnsubscribePage.module.css";

type Status = "loading" | "error" | "invalid" | "subscribed" | "stopped";

async function readStatus(token: string): Promise<Status> {
  try {
    const response = await fetch(unsubscribeStatusPath(token));
    if (response.status === 404) {
      return "invalid";
    }
    if (!response.ok) {
      return "error";
    }
    const { isSubscribed }: UnsubscribeStatus = await response.json();
    return isSubscribed ? "subscribed" : "stopped";
  } catch {
    return "error";
  }
}

/**
 * お知らせのメールの本文から開く、配信停止のページ。ログインしていなくても、URL のトークンのユーザーのメールを
 * 止められる。メールのリンクの検査や先読みで止まらないよう、開いただけでは止めず、ボタンを押したときに止める
 */
export function UnsubscribePage({ token }: { token: string }) {
  const [status, setStatus] = useState<Status>("loading");
  const load = useCallback(
    async () => setStatus(await readStatus(token)),
    [token],
  );

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <main className={styles.main} aria-busy={status === "loading"}>
      <RecordPageHeading icon={NotificationSettingsIcon}>
        メールの配信停止
      </RecordPageHeading>

      {status === "error" && (
        <div className={styles.error}>
          <Alert color="error">
            読み込めませんでした。時間をおいて、もう一度お試しください。
          </Alert>
          <Button variant="secondary" onPress={load}>
            もう一度読み込む
          </Button>
        </div>
      )}

      {status === "invalid" && (
        <Surface className={styles.content}>
          <p>
            このリンクは使えません。メールに書かれている URL
            が、途中で切れていないかを確かめてください。
          </p>
          <p className={styles.note}>
            通知設定の「メールでも受け取る」をオフにしても、メールを止められます（ログインが必要です）。
          </p>
          <NotificationSettingsLink />
        </Surface>
      )}

      {status === "subscribed" && (
        <Surface className={styles.content}>
          <p>
            このリンクが書かれたメールの宛先に、CANSHI
            からのお知らせのメールを送らないようにします。
          </p>
          <p className={styles.note}>
            端末に届く通知と、ログインのコードのメールは、これまでどおり届きます。
          </p>
          <div className={styles.actions}>
            <UnsubscribeButton
              token={token}
              onStopped={() => setStatus("stopped")}
            />
          </div>
        </Surface>
      )}

      {status === "stopped" && (
        <Surface className={styles.content}>
          <p>
            メールでの通知は止まっています。CANSHI
            からのお知らせのメールは届きません。
          </p>
          <p className={styles.note}>
            もう一度受け取るときは、通知設定で「メールでも受け取る」をオンにしてください（ログインが必要です）。
          </p>
          <NotificationSettingsLink />
        </Surface>
      )}
    </main>
  );
}

function NotificationSettingsLink() {
  return (
    <div className={styles.actions}>
      <ButtonLink href={NOTIFICATION_SETTINGS_PATH} variant="primary">
        通知設定を開く
      </ButtonLink>
    </div>
  );
}

/** メールを止めるボタン。メールアプリの「配信停止」と同じ URL に送る */
function UnsubscribeButton({
  token,
  onStopped,
}: {
  token: string;
  onStopped: () => void;
}) {
  const [isPending, setIsPending] = useState(false);

  async function handlePress() {
    setIsPending(true);
    const isStopped = await fetch(oneClickUnsubscribePath(token), {
      method: "POST",
    }).then(
      (response) => response.ok,
      () => false,
    );
    setIsPending(false);
    if (!isStopped) {
      addToast({
        title:
          "メールを止められませんでした。時間をおいて、もう一度お試しください",
        color: "error",
      });
      return;
    }
    addToast({ title: "メールでの通知を止めました", color: "success" });
    onStopped();
  }

  return (
    <Button variant="primary" isDisabled={isPending} onPress={handlePress}>
      {isPending ? "止めています..." : "メールでの通知を止める"}
    </Button>
  );
}
