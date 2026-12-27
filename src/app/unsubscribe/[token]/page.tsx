import { NotificationSettingsIcon } from "@canshi/shared/ui/RecordIcons";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui";
import { NOTIFICATION_SETTINGS_PATH } from "@/features/email-notifications/domain/defaults";
import { isSubscribedToEmail } from "@/features/email-notifications/infrastructure/queries";
import { unsubscribeFromEmailAction } from "@/features/email-notifications/presentation/actions";
import { UnsubscribeButton } from "@/features/email-notifications/presentation/UnsubscribeButton";
import { readUnsubscribeToken } from "@/features/email-notifications/presentation/unsubscribe";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "メールの配信停止",
  // URL にトークンが含まれるため、遷移先へ URL を送らない
  referrer: "no-referrer",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

type UnsubscribePageProps = {
  params: Promise<{ token: string }>;
};

/**
 * お知らせのメールの本文から開く、配信停止のページ。ログインしていなくても、URL のトークンのユーザーのメールを
 * 止められる。メールのリンクの検査や先読みで止まらないよう、開いただけでは止めず、ボタンを押したときに止める
 */
export default async function UnsubscribePage({
  params,
}: UnsubscribePageProps) {
  const { token } = await params;
  const { env } = getCloudflareContext();
  const userId = await readUnsubscribeToken(token, env);

  return (
    <main className={styles.main}>
      <RecordPageHeading icon={NotificationSettingsIcon}>
        メールの配信停止
      </RecordPageHeading>

      {userId === null ? (
        <Surface className={styles.content}>
          <p>
            このリンクは使えません。メールに書かれている URL
            が、途中で切れていないかを確かめてください。
          </p>
          <p className={styles.note}>
            通知設定の「メールでも受け取る」をオフにしても、メールを止められます（ログインが必要です）。
          </p>
          <div className={styles.actions}>
            <ButtonLink href={NOTIFICATION_SETTINGS_PATH} variant="primary">
              通知設定を開く
            </ButtonLink>
          </div>
        </Surface>
      ) : (await isSubscribedToEmail(userId, env.DB)) ? (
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
              action={unsubscribeFromEmailAction.bind(null, token)}
            />
          </div>
        </Surface>
      ) : (
        <Surface className={styles.content}>
          <p>
            メールでの通知は止まっています。CANSHI
            からのお知らせのメールは届きません。
          </p>
          <p className={styles.note}>
            もう一度受け取るときは、通知設定で「メールでも受け取る」をオンにしてください（ログインが必要です）。
          </p>
          <div className={styles.actions}>
            <ButtonLink href={NOTIFICATION_SETTINGS_PATH} variant="primary">
              通知設定を開く
            </ButtonLink>
          </div>
        </Surface>
      )}
    </main>
  );
}
