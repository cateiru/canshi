import { ApiTokenIcon } from "@canshi/shared/ui/RecordIcons";
import { TbLock, TbPlus } from "react-icons/tb";
import { Breadcrumb, ButtonLink, Heading } from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { helpHref } from "@/features/help/topics";
import { Link } from "@/features/navigation/Link";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import styles from "./ApiTokensPage.module.css";
import {
  type ApiTokenFieldsFragment,
  ApiTokensPageDocument,
} from "./apiTokens.generated";
import { DeleteApiTokenButton } from "./DeleteApiTokenButton";
import { describeApiToken } from "./describeApiToken";
import { API_TOKENS_PATH } from "./paths";

/**
 * ログイン中のユーザーが発行した API トークンの一覧。トークンの発行（`NewApiTokenPage`）・権限の変更
 * （`ApiTokenPage`）・削除ができる。トークンそのものは保存していないため表示しない
 */
export function ApiTokensPage() {
  const query = useGraphqlQuery(ApiTokensPageDocument, {});

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "設定", href: "/settings" },
          { label: "外部接続", href: "/settings/external-connections" },
          { label: "APIトークン" },
        ]}
      />

      <header className={styles.header}>
        <RecordPageHeading icon={ApiTokenIcon}>APIトークン</RecordPageHeading>
        <p className={styles.description}>
          API
          を使うためのトークンを発行し、トークンごとに書き込みを許可するかを選べます。API
          の使い方は、
          <Link href={helpHref("api")} className={styles.link}>
            ヘルプの「APIの使い方」
          </Link>
          を見てください。
        </p>
      </header>

      <div className={styles.newAction}>
        <ButtonLink
          href={`${API_TOKENS_PATH}/new`}
          variant="primary"
          leftIcon={TbPlus}
        >
          トークンを発行する
        </ButtonLink>
      </div>

      {query.status === "success" ? (
        <Tokens tokens={query.data.viewer.apiTokens} reload={query.reload} />
      ) : (
        <GraphqlQueryFallback query={query} />
      )}
    </main>
  );
}

type TokensProps = {
  tokens: ApiTokenFieldsFragment[];
  reload: () => Promise<void>;
};

function Tokens({ tokens, reload }: TokensProps) {
  return (
    <section className={styles.section} aria-labelledby="api-tokens">
      <div className={styles.sectionHeader}>
        <Heading level={2} size="lg" id="api-tokens">
          発行したトークン
        </Heading>
        <span className={styles.count}>{tokens.length}件</span>
      </div>
      {tokens.length === 0 ? (
        <Surface className={styles.empty}>
          <p className={styles.description}>発行したトークンはありません。</p>
        </Surface>
      ) : (
        <>
          <p className={styles.description}>
            使わなくなったトークンや、漏れたおそれのあるトークンは削除してください。
          </p>
          <ul className={styles.tokens}>
            {tokens.map((token) => {
              const { permission, expiry, lastUsedAt, createdAt } =
                describeApiToken(token);
              return (
                <li key={token.id}>
                  <Surface
                    className={styles.token}
                    aria-label={`トークン「${token.name}」`}
                  >
                    <Heading level={3} size="lg" className={styles.name}>
                      {token.name}
                    </Heading>
                    <dl className={styles.details}>
                      <div>
                        <dt>権限</dt>
                        <dd>{permission}</dd>
                      </div>
                      <div>
                        <dt>有効期限</dt>
                        <dd>{expiry}</dd>
                      </div>
                      <div>
                        <dt>最終利用日時</dt>
                        <dd>{lastUsedAt}</dd>
                      </div>
                      <div>
                        <dt>発行日時</dt>
                        <dd>{createdAt}</dd>
                      </div>
                    </dl>
                    <div className={styles.actions}>
                      {token.canWrite === null ? null : (
                        <ButtonLink
                          href={`${API_TOKENS_PATH}/${token.id}`}
                          leftIcon={TbLock}
                        >
                          権限を変更
                        </ButtonLink>
                      )}
                      <DeleteApiTokenButton
                        tokenId={token.id}
                        tokenName={token.name}
                        createdAt={createdAt}
                        reload={reload}
                      />
                    </div>
                  </Surface>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
