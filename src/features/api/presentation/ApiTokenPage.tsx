import { ApiTokenIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbLock, TbPlus } from "react-icons/tb";
import { Alert, Breadcrumb, ButtonLink } from "@/components/ui";
import { LEGACY_API_TOKEN_MESSAGE } from "@/domain/api/labels";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import styles from "./ApiTokenPage.module.css";
import { ApiTokenPermissionForm } from "./ApiTokenPermissionForm";
import {
  ApiTokenPageDocument,
  UpdateApiTokenDocument,
} from "./apiTokens.generated";
import { describeApiToken } from "./describeApiToken";
import { API_TOKENS_PATH } from "./paths";

/** 発行した API トークンの 1 つについて、権限を変えるページ */
export function ApiTokenPage({ tokenId }: { tokenId: string }) {
  const query = useGraphqlQuery(
    ApiTokenPageDocument,
    { id: tokenId },
    { forEditing: true },
  );
  const updateToken = useGraphqlMutation(UpdateApiTokenDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { apiToken: token } = query.data;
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

      {token.canWrite === null ? (
        <>
          <Alert color="warning">{LEGACY_API_TOKEN_MESSAGE}。</Alert>
          <ButtonLink
            href={`${API_TOKENS_PATH}/new`}
            variant="primary"
            leftIcon={TbPlus}
          >
            トークンを発行する
          </ButtonLink>
        </>
      ) : (
        <Surface
          title="権限"
          titleId="api-token-permissions"
          titleSize="lg"
          icon={<ScaledIcon icon={TbLock} aria-hidden="true" size={20} />}
          gap="sm"
        >
          <p className={styles.description}>
            このトークンでできることを選びます。変更はすぐに反映されます。
          </p>
          <ApiTokenPermissionForm
            canWrite={token.canWrite}
            save={(canWrite) =>
              updateToken({ id: tokenId, input: { canWrite } })
            }
          />
        </Surface>
      )}
    </main>
  );
}
