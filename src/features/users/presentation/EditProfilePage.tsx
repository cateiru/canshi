"use client";

import { AccountSettingsIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import styles from "./EditProfilePage.module.css";
import {
  EditProfilePageDocument,
  UpdateViewerDocument,
} from "./profile.generated";
import { saveUserProfile } from "./saveUserProfile";
import { UserProfileForm } from "./UserProfileForm";

/** ログイン中のユーザーの名前・アイコンの編集 */
export function EditProfilePage() {
  const query = useGraphqlQuery(
    EditProfilePageDocument,
    {},
    { forEditing: true },
  );
  const updateViewer = useGraphqlMutation(UpdateViewerDocument);

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "設定", href: "/settings" },
          { label: "アカウント設定", href: "/settings/account" },
          { label: "プロフィールを編集する" },
        ]}
      />

      <header className={styles.header}>
        <RecordPageHeading icon={AccountSettingsIcon}>
          プロフィールを編集する
        </RecordPageHeading>
        <p className={styles.description}>
          あなたの名前とアイコンを変更できます。
        </p>
      </header>

      {query.status === "success" ? (
        <UserProfileForm
          action={(formData) =>
            saveUserProfile(
              formData,
              async (input) => (await updateViewer({ input })).updateViewer,
            )
          }
          defaultName={query.data.viewer.name}
          iconMediaAssetId={query.data.viewer.iconImage?.id ?? null}
        />
      ) : (
        <GraphqlQueryFallback query={query} />
      )}
    </main>
  );
}
