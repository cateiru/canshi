"use client";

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
import styles from "./AiConnectionPage.module.css";
import {
  AiConnectionPageDocument,
  UpdateAiConnectionPermissionsDocument,
} from "./aiConnections.generated";
import { describeAiConnection } from "./describeAiConnection";

/**
 * AI との接続の 1 つについて、そのアプリから読み取れる範囲と書き込める範囲を設定するページ。
 * 範囲は接続（OAuth のクライアント）ごとで、同意画面（`/oauth/authorize`）で選んだものを
 * 変えられる
 */
export function AiConnectionPage({ connectionId }: { connectionId: string }) {
  const query = useGraphqlQuery(
    AiConnectionPageDocument,
    { id: connectionId },
    { forEditing: true },
  );
  const updatePermissions = useGraphqlMutation(
    UpdateAiConnectionPermissionsDocument,
  );

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { aiConnection: connection, ...subjects } = query.data;
  const { clientName, Icon, connectedAt, lastUsedAt } =
    describeAiConnection(connection);

  return (
    <main className={styles.main}>
      <PageTitle>{clientName}</PageTitle>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "設定", href: "/settings" },
          { label: "外部接続", href: "/settings/external-connections" },
          { label: "AIとの接続", href: "/settings/ai-connections" },
          { label: clientName },
        ]}
      />

      <header className={styles.header}>
        <RecordPageHeading icon={Icon}>{clientName}</RecordPageHeading>
        <p className={styles.description}>
          このアプリから読み取れる情報と、書き込める情報を設定します。あとから作った家や登録したねこは、ここで許可するまで読み取れません。
        </p>
      </header>

      <Surface className={styles.summary} aria-label="接続の情報">
        <dl className={styles.details}>
          {connection.destination ? (
            <>
              <dt>接続先</dt>
              <dd>{connection.destination}</dd>
            </>
          ) : null}
          <dt>接続日時</dt>
          <dd>{connectedAt}</dd>
          <dt>最終接続日時</dt>
          <dd>{lastUsedAt}</dd>
        </dl>
      </Surface>

      <Surface
        title="許可する範囲"
        titleId="ai-permissions"
        titleSize="lg"
        icon={<ScaledIcon icon={TbEye} aria-hidden="true" size={20} />}
        gap="sm"
      >
        <p className={styles.description}>
          チェックを入れた権限に対してAIが操作できるようになります。
        </p>
        <PermissionsForm
          save={(permissions) =>
            updatePermissions({ id: connectionId, permissions })
          }
          tree={toPermissionTree(subjects, connection.permissions)}
          subject="このアプリ"
        />
      </Surface>
    </main>
  );
}
