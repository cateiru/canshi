import { NotificationSettingsIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { Metadata } from "next";
import { TbClock, TbDeviceMobile, TbMail, TbPaw } from "react-icons/tb";
import { Alert, Breadcrumb, ButtonLink, NavCard } from "@/components/ui";
import {
  listCurrentUserCats,
  requireUser,
} from "@/features/auth/presentation/session";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { CatAvatar } from "@/features/cats/presentation/CatAvatar";
import { CatIcon } from "@/features/cats/presentation/CatIcon";
import { canUseEmailNotifications } from "@/features/email-notifications/domain/availability";
import { getEmailConfig } from "@/features/email-notifications/infrastructure/emailSender";
import { isSubscribedToEmail } from "@/features/email-notifications/infrastructure/queries";
import { EmailNotificationToggle } from "@/features/email-notifications/presentation/EmailNotificationToggle";
import { PushSubscriptionToggle } from "@/features/push/presentation/PushSubscriptionToggle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "通知設定",
};

export default async function NotificationSettingsPage() {
  const user = await requireUser();
  // メールでの通知を使えない権限のユーザーには、設定ごと表示しない
  const canUseEmail = canUseEmailNotifications(user.role);
  const [cats, isEmailSubscribed] = await Promise.all([
    listCurrentUserCats(),
    canUseEmail ? isSubscribedToEmail(user.id) : false,
  ]);
  const canSendEmail = getEmailConfig(getCloudflareContext().env) !== null;

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/home" },
          { label: "設定", href: "/settings" },
          { label: "通知設定" },
        ]}
      />

      <header className={styles.header}>
        <RecordPageHeading icon={NotificationSettingsIcon}>
          通知設定
        </RecordPageHeading>
        <p className={styles.description}>
          お知らせの受け取り方と、ねこごとのお知らせを設定できます。
        </p>
      </header>

      <Alert color="info" aria-label="通知が届く時間">
        <TbClock
          className={`${styles.sectionIcon} ${styles.scheduleIcon}`}
          aria-hidden="true"
        />
        <div>
          <p className={styles.scheduleTitle}>
            お知らせは毎日 <strong>18:00</strong>（日本時間）に届きます。
          </p>
          <p>掃除記録は、対象ごとに通知時刻を指定することもできます。</p>
          <p>
            ごはんのお知らせは、家の設定の「ごはんの時間」で登録した時間に届きます。
          </p>
        </div>
      </Alert>

      <Surface
        title={
          <span className={styles.sectionTitle}>
            <TbDeviceMobile className={styles.sectionIcon} aria-hidden="true" />
            この端末での通知
          </span>
        }
      >
        <p className={styles.sectionDescription}>
          通知の受け取りは、お使いの端末ごとに設定してください。
        </p>
        <PushSubscriptionToggle />
      </Surface>

      {canUseEmail ? (
        <Surface
          title={
            <span className={styles.sectionTitle}>
              <TbMail className={styles.sectionIcon} aria-hidden="true" />
              メールでの通知
            </span>
          }
        >
          <p className={styles.sectionDescription}>
            ログインに使っているメールアドレスに届きます。同じ時間のお知らせは、1
            通にまとめます。
          </p>
          {canSendEmail ? (
            <EmailNotificationToggle defaultSelected={isEmailSubscribed} />
          ) : (
            <Alert color="info">
              メールでの通知はこの環境では設定されていません
            </Alert>
          )}
        </Surface>
      ) : null}

      <Surface
        className={styles.catSection}
        title={
          <span className={styles.sectionTitle}>
            <CatIcon className={styles.sectionIcon} aria-hidden="true" />
            ねこごとの通知設定
          </span>
        }
      >
        <p className={styles.sectionDescription}>
          記念日やお手入れのお知らせを、ねこごとに設定できます。
        </p>
        {cats.length === 0 ? (
          <div className={styles.emptyState}>
            <ScaledIcon icon={TbPaw} size={32} aria-hidden="true" />
            <p>まだねこが登録されていません。</p>
            <ButtonLink href="/cats/new" variant="secondary">
              ねこを登録する
            </ButtonLink>
          </div>
        ) : (
          <ul className={styles.catList}>
            {cats.map((cat) => (
              <li key={cat.id}>
                <NavCard
                  href={`/cats/${cat.id}/notification-settings`}
                  avatar={
                    <CatAvatar
                      name={cat.name}
                      profileMediaAssetId={cat.profileMediaAssetId}
                    />
                  }
                  title={cat.name}
                  description={
                    isMemorialCat(cat)
                      ? "メモリーに移したため、お知らせは届きません"
                      : undefined
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </Surface>
    </main>
  );
}
