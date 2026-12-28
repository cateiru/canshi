"use client";

import { NotificationSettingsIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { formatMemorialDate } from "@/features/cats/domain/memorial";
import { MemorialNotice } from "@/features/cats/presentation/MemorialNotice";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound } from "@/features/navigation/router";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import styles from "./CatNotificationSettingsPage.module.css";
import { NotificationSettingsForm } from "./NotificationSettingsForm";
import {
  CatNotificationSettingsPageDocument,
  UpdateCatNotificationSettingsDocument,
} from "./notificationSettings.generated";
import { saveNotificationSettings } from "./saveNotificationSettings";

/** 猫ごとの通知の設定 */
export function CatNotificationSettingsPage({ catId }: { catId: string }) {
  const query = useGraphqlQuery(
    CatNotificationSettingsPageDocument,
    { catId },
    { forEditing: true },
  );
  const updateSettings = useGraphqlMutation(
    UpdateCatNotificationSettingsDocument,
  );

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat } = query.data;
  if (!cat) {
    notFound();
  }
  const settings = cat.notificationSettings;

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}の通知設定`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "設定", href: "/settings" },
          { label: "通知設定", href: "/settings/notifications" },
          { label: cat.name },
        ]}
      />

      <RecordPageHeading icon={NotificationSettingsIcon}>
        {cat.name}の通知設定
      </RecordPageHeading>

      {cat.memorialDate ? (
        // メモリーへ移した猫にはお知らせを出さないため、設定は表示しない
        <MemorialNotice>
          <p>
            {formatMemorialDate(cat.memorialDate)}
            にメモリーに移したため、このねこのお知らせは届きません。
          </p>
        </MemorialNotice>
      ) : (
        <>
          <p>
            このねこの記念日や、お手入れのタイミング、長引いている症状をお知らせします。
          </p>
          <NotificationSettingsForm
            action={(formData) =>
              saveNotificationSettings(
                formData,
                settings.cleaningTargets.map(
                  ({ cleaningTarget }) => cleaningTarget.id,
                ),
                (input) => updateSettings({ catId, input }),
              )
            }
            settings={settings}
          />
        </>
      )}
    </main>
  );
}
