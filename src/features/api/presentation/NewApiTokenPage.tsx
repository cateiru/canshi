import { ApiTokenIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { ApiTokenForm } from "./ApiTokenForm";
import { CreateApiTokenDocument } from "./apiTokens.generated";
import { issueApiToken } from "./issueApiToken";
import styles from "./NewApiTokenPage.module.css";
import { API_TOKENS_PATH } from "./paths";

/** API トークンの名前・有効期限・権限を選んで発行するページ */
export function NewApiTokenPage() {
  const createToken = useGraphqlMutation(CreateApiTokenDocument);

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

      <ApiTokenForm
        action={(formData) =>
          issueApiToken(formData, async (input) => {
            const { createApiToken } = await createToken({ input });
            return {
              token: createApiToken.token,
              expiresAt: createApiToken.apiToken.expiresAt,
            };
          })
        }
      />
    </main>
  );
}
