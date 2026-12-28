"use client";

import { NotificationSettingsIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbClock, TbDeviceMobile, TbMail, TbPaw } from "react-icons/tb";
import { Alert, Breadcrumb, ButtonLink, NavCard } from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { CatAvatar } from "@/features/cats/presentation/CatAvatar";
import { CatIcon } from "@/features/cats/presentation/CatIcon";
import { EmailNotificationToggle } from "@/features/email-notifications/presentation/EmailNotificationToggle";
import { SetEmailNotificationEnabledDocument } from "@/features/email-notifications/presentation/emailNotifications.generated";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlAction } from "@/features/graphql/presentation/client/useGraphqlAction";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { PushSubscriptionToggle } from "@/features/push/presentation/PushSubscriptionToggle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import styles from "./NotificationSettingsPage.module.css";
import { NotificationSettingsPageDocument } from "./notificationSettings.generated";

/** お知らせの受け取り方（この端末・メール）と、猫ごとの設定への入り口 */
export function NotificationSettingsPage() {
  const query = useGraphqlQuery(NotificationSettingsPageDocument, {});
  const setEmailEnabled = useGraphqlAction(
    SetEmailNotificationEnabledDocument,
    query.reload,
  );
  // メールでの通知を使えない権限のユーザーでは null になり、設定ごと表示しない
  const email =
    query.status === "success"
      ? query.data.viewer.emailNotificationSettings
      : null;

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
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

      {query.status === "success" ? (
        <>
          {email ? (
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
              {email.isSendable ? (
                <EmailNotificationToggle
                  isEnabled={email.isEnabled}
                  onChange={(isEnabled) => setEmailEnabled({ isEnabled })}
                />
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
            {query.data.cats.length === 0 ? (
              <div className={styles.emptyState}>
                <ScaledIcon icon={TbPaw} size={32} aria-hidden="true" />
                <p>まだねこが登録されていません。</p>
                <ButtonLink href="/cats/new" variant="secondary">
                  ねこを登録する
                </ButtonLink>
              </div>
            ) : (
              <ul className={styles.catList}>
                {query.data.cats.map((cat) => (
                  <li key={cat.id}>
                    <NavCard
                      href={`/cats/${cat.id}/notification-settings`}
                      avatar={
                        <CatAvatar
                          name={cat.name}
                          profileMediaAssetId={cat.profileImage?.id ?? null}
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
        </>
      ) : (
        <GraphqlQueryFallback query={query} />
      )}
    </main>
  );
}
