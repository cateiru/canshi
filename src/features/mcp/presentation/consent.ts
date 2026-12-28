import type { PermissionTree } from "@/features/external-access/domain/permissionRules";

/**
 * 同意画面に表示する内容（`GET /oauth/consent` の応答）。画面の URL のクエリは誰でも作れるため、そのまま表示せず、
 * Worker（`./authorize.ts`）が検証したものを読む
 */
export interface McpConsent {
  /** クライアントが登録時に名乗った名前。自己申告のため、`redirectUri` も一緒に見せる */
  clientName: string | null;
  /** 認可コードを渡す先。クライアントに登録済みであることを確認している */
  redirectUri: string;
  /** 接続に使うアカウント（ログイン中のユーザー）の名前 */
  userName: string;
  /** 許可する範囲の初期の状態。同じアプリに前回同意したときの範囲があれば、それにする */
  permissionTree: PermissionTree;
}

/** 同意画面に表示する、認可コードの渡し先 */
export interface RedirectUriDisplay {
  /** ひと目で確かめる部分。http(s) はホスト（ポートを含む）、それ以外（アプリのスキーム）は URI 全体 */
  host: string;
  /** 確かめたいときに見る URI 全体。`host` が URI 全体のとき（アプリのスキーム・URL として読めない）は null */
  uri: string | null;
}

/**
 * 認可コードの渡し先を、同意画面に表示する形にする（`formatRedirectUri` を参照）。
 *
 * クライアントの名前は登録時の自己申告で、有名なアプリの名前を名乗ることもできるため、
 * ユーザーが接続先を見分けられるよう、クライアントに登録済みであることを確認した渡し先を見せる。
 * http(s) の URI 全体は、URL として解釈した形（ホストの小文字化・Punycode 化など）で返し、
 * 見た目の似た文字で別のホストを装えないようにする
 */
export function describeRedirectUri(redirectUri: string): RedirectUriDisplay {
  let url: URL;
  try {
    url = new URL(redirectUri);
  } catch {
    return { host: redirectUri, uri: null };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { host: redirectUri, uri: null };
  }
  return { host: url.host, uri: url.href };
}

/**
 * 認可コードの渡し先を画面に表示する形にする。http(s) はホスト名だけ、
 * それ以外（アプリのスキーム）は URI 全体を表示する
 */
export function formatRedirectUri(redirectUri: string) {
  return describeRedirectUri(redirectUri).host;
}
