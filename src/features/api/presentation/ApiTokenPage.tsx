"use client";

import { ApiTokenIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbEye } from "react-icons/tb";
import { Breadcrumb } from "@/components/ui";
import { PermissionsForm } from "@/features/external-access/presentation/PermissionsForm";
import { toPermissionTree } from "@/features/external-access/presentation/permissionTree";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import styles from "./ApiTokenPage.module.css";
import {
  ApiTokenPageDocument,
  UpdateApiTokenPermissionsDocument,
} from "./apiTokens.generated";
import { describeApiToken } from "./describeApiToken";
import { API_TOKENS_PATH } from "./paths";

/** 発行した API トークンの 1 つについて、読み取れる範囲と書き込める範囲を変えるページ */
export function ApiTokenPage({ tokenId }: { tokenId: string }) {
  const query = useGraphqlQuery(
    ApiTokenPageDocument,
    { id: tokenId },
    { forEditing: true },
  );
  const updatePermissions = useGraphqlMutation(
    UpdateApiTokenPermissionsDocument,
  );

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { apiToken: token, ...subjects } = query.data;
  const { expiry, lastUsedAt, createdAt } = describeApiToken(token);

  return (
    <main className={styles.main}>
      <PageTitle>{token.name}</PageTitle>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "設定", href: "/settings" },
          { label: "外部接続", href: "/settings/external-connections" },
          { label: "APIトークン", href: API_TOKENS_PATH },
          { label: token.name },
        ]}
      />

      <header className={styles.header}>
        <RecordPageHeading icon={ApiTokenIcon}>{token.name}</RecordPageHeading>
        <p className={styles.description}>
          このトークンで読み取れる情報と、書き込める情報を設定します。変更はすぐに反映されます。あとから作った家や登録したねこは、ここで許可するまで読み取れません。
        </p>
      </header>

      <Surface className={styles.summary} aria-label="トークンの情報">
        <dl className={styles.details}>
          <dt>有効期限</dt>
          <dd>{expiry}</dd>
          <dt>最終利用日時</dt>
          <dd>{lastUsedAt}</dd>
          <dt>発行日時</dt>
          <dd>{createdAt}</dd>
        </dl>
      </Surface>

      <Surface
        title="許可する範囲"
        titleId="api-token-permissions"
        titleSize="lg"
        icon={<ScaledIcon icon={TbEye} aria-hidden="true" size={20} />}
        gap="sm"
      >
        <p className={styles.description}>
          チェックを入れた権限だけを、このトークンで使えます。
        </p>
        <PermissionsForm
          save={(permissions) =>
            updatePermissions({ id: tokenId, permissions })
          }
          tree={toPermissionTree(subjects, token.permissions)}
          subject="このトークン"
        />
      </Surface>
    </main>
  );
}
