"use client";

import { ApiTokenIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { toPermissionTree } from "@/features/external-access/presentation/permissionTree";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { ApiTokenForm } from "./ApiTokenForm";
import {
  CreateApiTokenDocument,
  NewApiTokenPageDocument,
  type NewApiTokenPageQuery,
} from "./apiTokens.generated";
import { issueApiToken } from "./issueApiToken";
import styles from "./NewApiTokenPage.module.css";
import { API_TOKENS_PATH } from "./paths";

/** API トークンの名前・有効期限・許可する範囲を選んで発行するページ */
export function NewApiTokenPage() {
  const query = useGraphqlQuery(
    NewApiTokenPageDocument,
    {},
    { forEditing: true },
  );

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "設定", href: "/settings" },
          { label: "外部接続", href: "/settings/external-connections" },
          { label: "APIトークン", href: API_TOKENS_PATH },
          { label: "トークンを発行する" },
        ]}
      />

      <RecordPageHeading icon={ApiTokenIcon}>
        APIトークンを発行する
      </RecordPageHeading>

      {query.status === "success" ? (
        <IssueForm subjects={query.data} />
      ) : (
        <GraphqlQueryFallback query={query} />
      )}
    </main>
  );
}

function IssueForm({ subjects }: { subjects: NewApiTokenPageQuery }) {
  const createToken = useGraphqlMutation(CreateApiTokenDocument);
  const tree = toPermissionTree(subjects);

  return (
    <ApiTokenForm
      tree={tree}
      action={(formData) =>
        issueApiToken(formData, tree, async (input) => {
          const { createApiToken } = await createToken({ input });
          return {
            token: createApiToken.token,
            expiresAt: createApiToken.apiToken.expiresAt,
          };
        })
      }
    />
  );
}
