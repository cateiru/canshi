"use client";

import { AiConnectionIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { useCallback, useEffect, useState } from "react";
import { TbEye, TbUser } from "react-icons/tb";
import { Alert, Button, Heading } from "@/components/ui";
import { PermissionTreeField } from "@/features/external-access/presentation/PermissionTreeField";
import { goToLogin } from "@/features/graphql/presentation/client/login";
import { RATE_LIMITED_MESSAGE } from "@/features/rate-limits/domain/rateLimitPolicy";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { ConsentActionsHint } from "./ConsentActionsHint";
import { getMcpClientIcon } from "./clientIcons";
import { describeRedirectUri, type McpConsent } from "./consent";
import styles from "./McpConsentPage.module.css";
import { OAUTH_AUTHORIZE_PATH, OAUTH_CONSENT_PATH } from "./paths";

type State =
  | { status: "loading" }
  /** もう一度読めば表示できる見込みのあるエラー */
  | { status: "error"; message: string }
  /** 認可リクエストが正しくない */
  | { status: "invalid" }
  | { status: "ready"; consent: McpConsent };

const LOAD_ERROR =
  "読み込めませんでした。時間をおいて、もう一度お試しください。";

async function readConsent(query: string): Promise<State> {
  try {
    const response = await fetch(`${OAUTH_CONSENT_PATH}?${query}`);
    switch (response.status) {
      case 200:
        return { status: "ready", consent: await response.json() };
      case 400:
        return { status: "invalid" };
      case 401:
        goToLogin();
        return { status: "loading" };
      case 429:
        return { status: "error", message: RATE_LIMITED_MESSAGE };
    }
  } catch {
    // つながらないときも、下のエラーにする
  }
  return { status: "error", message: LOAD_ERROR };
}

/**
 * ChatGPT などの MCP クライアントを接続するときの同意画面（`/oauth/authorize`）。認可リクエストの検証と、
 * 「許可する」「許可しない」の送信先（`POST /oauth/authorize`）の処理は Worker（`./authorize.ts`）が行い、
 * この画面は検証済みの内容と、この接続で読み取り・書き込みを許可する範囲の選択を表示するだけ
 */
export function McpConsentPage({
  query,
}: {
  /** この画面を開いたときのクエリ。読むときと送るときに、もう一度検証できるようそのまま渡す */
  query: string;
}) {
  const [state, setState] = useState<State>({ status: "loading" });
  const load = useCallback(
    async () => setState(await readConsent(query)),
    [query],
  );

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <main className={styles.main} aria-busy={state.status === "loading"}>
      <header className={styles.header}>
        <RecordPageHeading icon={AiConnectionIcon}>
          AIとの接続
        </RecordPageHeading>
      </header>

      {state.status === "ready" && (
        <ConsentForm consent={state.consent} query={query} />
      )}
      {state.status === "invalid" && (
        <Alert color="error">
          接続のリクエストが正しくありません。接続するアプリから、もう一度やり直してください。
        </Alert>
      )}
      {state.status === "error" && (
        <div className={styles.error}>
          <Alert color="error">{state.message}</Alert>
          <Button variant="secondary" onPress={load}>
            もう一度読み込む
          </Button>
        </div>
      )}
    </main>
  );
}

function ConsentForm({
  consent: { clientName, redirectUri, userName, permissionTree },
  query,
}: {
  consent: McpConsent;
  query: string;
}) {
  const ClientIcon = getMcpClientIcon(redirectUri);

  return (
    <>
      <Surface className={styles.connection} aria-labelledby="connecting-app">
        <div className={styles.app}>
          <span className={styles.appIcon}>
            <ClientIcon size={28} aria-hidden="true" />
          </span>
          <Heading
            level={2}
            size="lg"
            id="connecting-app"
            className={styles.appIdentity}
          >
            {clientName ?? "（名前がありません）"}
            <span className={styles.appRequest}>が接続を求めています</span>
          </Heading>
        </div>
        <dl className={styles.details}>
          <div>
            <dt>接続先</dt>
            <RedirectDestination redirectUri={redirectUri} />
          </div>
          <div>
            <dt>接続に使うアカウント</dt>
            <dd className={styles.account}>
              <ScaledIcon icon={TbUser} size={18} aria-hidden="true" />
              {userName} さん
            </dd>
          </div>
        </dl>
      </Surface>
      <form
        method="post"
        action={`${OAUTH_AUTHORIZE_PATH}?${query}`}
        className={styles.form}
      >
        <Surface
          title="許可する範囲"
          titleId="ai-permissions"
          titleSize="lg"
          icon={<ScaledIcon icon={TbEye} size={22} aria-hidden="true" />}
          gap="sm"
        >
          <p className={styles.note}>
            チェックを入れた権限に対してAIが操作できるようになります。これから作る家や登録するねこは、許可するまで読み取れません。
          </p>
          <PermissionTreeField
            tree={permissionTree.households}
            catalogOperations={permissionTree.catalogOperations}
            subject="このアプリ"
          />
        </Surface>
        <p className={styles.afterNote}>
          許可したあとも、設定の「外部接続」で範囲の変更や接続の解除ができます。
        </p>
        <div id="consent-actions" className={styles.actions}>
          <Button
            type="submit"
            variant="primary"
            name="decision"
            value="approve"
          >
            許可する
          </Button>
          <Button type="submit" name="decision" value="deny">
            許可しない
          </Button>
        </div>
      </form>
      <ConsentActionsHint targetId="consent-actions" />
    </>
  );
}

/**
 * 接続先（許可したあとにリダイレクトされる、認可コードの渡し先）。クライアントの名前は自己申告のため、
 * 有名なアプリの名前を装ったアプリを見分けられるよう、クライアントに登録済みであることを確認した渡し先を、
 * 太字のホストと、リダイレクトされる URI 全体で見せる。DCR・CIMD のどちらのクライアントも、Worker が
 * 登録の内容と照らし合わせた値を渡す
 */
function RedirectDestination({ redirectUri }: { redirectUri: string }) {
  const { host, uri } = describeRedirectUri(redirectUri);
  return (
    <dd>
      {host}
      {uri ? (
        <span className={styles.redirectUri}>{uri} にリダイレクトされます</span>
      ) : null}
    </dd>
  );
}
