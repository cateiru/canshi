import { AiConnectionIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { TbEye, TbUser } from "react-icons/tb";
import { Alert, Button, Heading } from "@/components/ui";
import { requireUser } from "@/features/auth/presentation/session";
import { PermissionTreeField } from "@/features/external-access/presentation/PermissionTreeField";
import { getMcpPermissionTree } from "@/features/mcp/infrastructure/permissions";
import { ConsentActionsHint } from "@/features/mcp/presentation/ConsentActionsHint";
import { getMcpClientIcon } from "@/features/mcp/presentation/clientIcons";
import {
  decodeMcpConsentRequest,
  describeRedirectUri,
  MCP_CONSENT_HEADER,
} from "@/features/mcp/presentation/consent";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "AIとの接続",
  // 認可リクエストの URL（state など）を外部の遷移先へ送らない。`no-referrer` にすると
  // 同意ボタンの POST に `Origin: null` が付き、Worker の Origin の確認で拒否されてしまう
  referrer: "same-origin",
};

export const dynamic = "force-dynamic";

type AuthorizePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * ChatGPT などの MCP クライアントを接続するときの同意画面。認可リクエストの検証と、
 * 「許可する」「許可しない」の送信先（`POST /oauth/authorize`）の処理は Worker
 * （`src/features/mcp/presentation/authorize.ts`）が行い、このページは検証済みの内容と、この接続で
 * 読み取り・書き込みを許可する範囲の選択を表示するだけ。
 * 未ログインのときは middleware がログイン画面へ送り、ログイン後にこのページへ戻る
 */
export default async function AuthorizePage({
  searchParams,
}: AuthorizePageProps) {
  const user = await requireUser();
  const consent = decodeMcpConsentRequest(
    (await headers()).get(MCP_CONSENT_HEADER),
  );
  // 同じアプリに前回同意したときの範囲があれば、それを初期の状態にする
  const permissionTree = consent
    ? await getMcpPermissionTree(
        user.id,
        consent.clientId,
        getCloudflareContext().env.DB,
      )
    : null;
  const ClientIcon = getMcpClientIcon(consent?.redirectUri ?? null);

  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <RecordPageHeading icon={AiConnectionIcon}>
          AIとの接続
        </RecordPageHeading>
      </header>

      {consent && permissionTree ? (
        <>
          <Surface
            className={styles.connection}
            aria-labelledby="connecting-app"
          >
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
                {consent.clientName ?? "（名前がありません）"}
                <span className={styles.appRequest}>が接続を求めています</span>
              </Heading>
            </div>
            <dl className={styles.details}>
              <div>
                <dt>接続先</dt>
                <RedirectDestination redirectUri={consent.redirectUri} />
              </div>
              <div>
                <dt>接続に使うアカウント</dt>
                <dd className={styles.account}>
                  <ScaledIcon icon={TbUser} size={18} aria-hidden="true" />
                  {user.name} さん
                </dd>
              </div>
            </dl>
          </Surface>
          <form
            method="post"
            action={`/oauth/authorize?${toQueryString(await searchParams)}`}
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
      ) : (
        <Alert color="error">
          接続のリクエストが正しくありません。接続するアプリから、もう一度やり直してください。
        </Alert>
      )}
    </main>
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

/** 同意画面を開いたときのクエリを、送信先（`POST /oauth/authorize`）でもう一度検証できるよう戻す */
function toQueryString(
  searchParams: Record<string, string | string[] | undefined>,
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined) {
        query.append(key, item);
      }
    }
  }
  return query.toString();
}
