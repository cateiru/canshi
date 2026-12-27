"use client";

import { AiConnectionIcon } from "@canshi/shared/ui/RecordIcons";
import { TbEye, TbPlugConnected } from "react-icons/tb";
import { Breadcrumb, ButtonLink, Heading } from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import styles from "./AiConnectionsPage.module.css";
import {
  type AiConnectionFieldsFragment,
  AiConnectionsPageDocument,
} from "./aiConnections.generated";
import { describeAiConnection } from "./describeAiConnection";
import { RevokeMcpConnectionButton } from "./RevokeMcpConnectionButton";

/**
 * ChatGPT などの AI のアプリ（MCP クライアント）に、同意画面（`/oauth/authorize`）で
 * 許可した接続の一覧。接続ごとに、許可する範囲の設定（`AiConnectionPage`）と解除ができる
 */
export function AiConnectionsPage() {
  const query = useGraphqlQuery(AiConnectionsPageDocument, {});

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "設定", href: "/settings" },
          { label: "外部接続", href: "/settings/external-connections" },
          { label: "AIとの接続" },
        ]}
      />

      <header className={styles.header}>
        <RecordPageHeading icon={AiConnectionIcon}>
          AIとの接続
        </RecordPageHeading>
        <p className={styles.description}>
          接続しているアプリの確認や解除、アプリごとに読み取れる情報と許可する操作の設定ができます。
        </p>
      </header>

      {query.status === "success" ? (
        <Connections
          connections={query.data.viewer.aiConnections}
          reload={query.reload}
        />
      ) : (
        <GraphqlQueryFallback query={query} />
      )}
    </main>
  );
}

type ConnectionsProps = {
  connections: AiConnectionFieldsFragment[];
  reload: () => Promise<void>;
};

function Connections({ connections, reload }: ConnectionsProps) {
  return (
    <section className={styles.section} aria-labelledby="ai-connections">
      <div className={styles.sectionHeader}>
        <Heading level={2} size="lg" id="ai-connections">
          接続しているアプリ
        </Heading>
        <span className={styles.count}>{connections.length}件</span>
      </div>
      {connections.length === 0 ? (
        <Surface className={styles.empty}>
          <span className={styles.appIcon}>
            <TbPlugConnected size={28} aria-hidden="true" />
          </span>
          <Heading level={3} size="md">
            接続しているアプリはありません
          </Heading>
          <p className={styles.description}>
            ChatGPT など、接続したい AI のアプリから CANSHI
            への接続を始めてください。
          </p>
        </Surface>
      ) : (
        <>
          <p className={styles.sectionDescription}>
            心当たりのない接続や、使わなくなった接続は解除してください。
          </p>
          <ul className={styles.connections}>
            {connections.map((connection) => {
              const {
                clientName,
                Icon: ClientIcon,
                connectedAt,
                lastUsedAt,
              } = describeAiConnection(connection);
              return (
                <li key={connection.id}>
                  <Surface
                    className={styles.connection}
                    aria-label={`${clientName}との接続`}
                  >
                    <div className={styles.app}>
                      <span className={styles.appIcon}>
                        <ClientIcon size={28} aria-hidden="true" />
                      </span>
                      <div className={styles.identity}>
                        <Heading level={3} size="lg">
                          {clientName}
                        </Heading>
                      </div>
                    </div>
                    <dl className={styles.details}>
                      {connection.destination ? (
                        <div>
                          <dt>接続先</dt>
                          <dd>{connection.destination}</dd>
                        </div>
                      ) : null}
                      <div>
                        <dt>接続日時</dt>
                        <dd>{connectedAt}</dd>
                      </div>
                      <div>
                        <dt>最終接続日時</dt>
                        <dd>{lastUsedAt}</dd>
                      </div>
                    </dl>
                    <div className={styles.actions}>
                      <ButtonLink
                        href={`/settings/ai-connections/${connection.id}`}
                        leftIcon={TbEye}
                      >
                        許可する範囲
                      </ButtonLink>
                      <RevokeMcpConnectionButton
                        connectionId={connection.id}
                        clientName={clientName}
                        connectedAt={connectedAt}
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
