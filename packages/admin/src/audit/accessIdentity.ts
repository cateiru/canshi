import {
  createRemoteJWKSet,
  errors,
  type JWTVerifyGetKey,
  jwtVerify,
} from "jose";

/**
 * 管理画面を操作した人を、Cloudflare Access が管理画面へのリクエストに付ける JWT から読む。
 *
 * 管理画面はアプリ内で認証せず Access に任せている（docs/deploy.md の「管理画面」節）。Access を通った
 * リクエストには、認証した人の JWT（`Cf-Access-Jwt-Assertion`）が付く。同じく Access が付ける
 * `Cf-Access-Authenticated-User-Email` は署名がなく、Access の設定の不備で Access を通らずに届いた
 * リクエストでは誰でも偽れるため使わない。
 *
 * JWT は、チーム（`https://<チーム名>.cloudflareaccess.com`）の公開鍵で署名を確かめ、発行者（`iss`）が
 * このチームであること、宛先（`aud`）が管理画面を守る Access のアプリケーション（本番の `admin.canshi.app` の
 * Self-hosted アプリケーションと、プレビュー・バージョンの URL を守る Worker 単位の Access）のどれかで
 * あることを確かめる。同じチームのほかのアプリケーション向けの JWT を、管理画面の操作として記録しないため。
 *
 * ここではリクエストを断らない。リクエストを通すかどうかは、これまでどおり Access が決める
 */

/** Access が管理画面へのリクエストに付ける、認証した人の JWT のヘッダー */
export const ACCESS_JWT_HEADER = "Cf-Access-Jwt-Assertion";

/** 端末の時計のずれを許す秒数 */
const CLOCK_TOLERANCE_SECONDS = 60;

/** チームの公開鍵の取得を待つ時間 */
const JWKS_TIMEOUT_MS = 3_000;

/** JWT を確かめるための設定 */
export type AccessConfig = {
  /** JWT の発行者（`https://<チーム名>.cloudflareaccess.com`） */
  issuer: string;
  /** 管理画面を守る Access のアプリケーションの AUD のタグ */
  audiences: string[];
};

export type AccessIdentity =
  | {
      ok: true;
      /** 認証した人のメールアドレス。サービストークンで認証したときは null */
      email: string | null;
      /** サービストークンで認証したときの、サービストークンの Client ID */
      serviceTokenClientId: string | null;
    }
  | {
      ok: false;
      /**
       * - `not-configured`：チームのドメイン・AUD のタグ（`ACCESS_TEAM_DOMAIN`・`ACCESS_AUD`）が未設定
       *   （ローカルの開発など）
       * - `missing`：JWT が付いていない（Access を通っていない）
       * - `invalid`：JWT が誤っている（署名・発行者・宛先・期限の誤りなど）
       * - `unverifiable`：チームの公開鍵を取得できず、確かめられなかった
       */
      reason: "not-configured" | "missing" | "invalid" | "unverifiable";
      /** `invalid`・`unverifiable` の理由（jose のエラーのコードなど） */
      detail?: string;
    };

/**
 * 環境変数から JWT を確かめるための設定を作る。どちらかが未設定・誤りなら null。
 *
 * - `ACCESS_TEAM_DOMAIN`：チームのドメイン（`<チーム名>.cloudflareaccess.com`。`https://` は付けても
 *   付けなくてもよい）
 * - `ACCESS_AUD`：Access のアプリケーションの AUD のタグ。複数あればカンマで区切る
 */
export function readAccessConfig(env: {
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
}): AccessConfig | null {
  const teamDomain = env.ACCESS_TEAM_DOMAIN?.trim();
  const audiences = (env.ACCESS_AUD ?? "")
    .split(",")
    .map((audience) => audience.trim())
    .filter((audience) => audience !== "");
  if (!teamDomain || audiences.length === 0) {
    return null;
  }
  try {
    const url = new URL(
      teamDomain.includes("://") ? teamDomain : `https://${teamDomain}`,
    );
    return url.protocol === "https:" ? { issuer: url.origin, audiences } : null;
  } catch {
    return null;
  }
}

// Worker のアイソレートが再利用される間は、同じチームの公開鍵の取得を使い回す（jose がキャッシュする）
const jwksCache = new Map<string, JWTVerifyGetKey>();

function getAccessJwks(issuer: string): JWTVerifyGetKey {
  let jwks = jwksCache.get(issuer);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL("/cdn-cgi/access/certs", issuer), {
      timeoutDuration: JWKS_TIMEOUT_MS,
    });
    jwksCache.set(issuer, jwks);
  }
  return jwks;
}

/**
 * 公開鍵を取得できなかったエラーか。時間切れ・取得の失敗（200 以外の応答は jose の汎用のエラー、
 * 通信の失敗は jose のエラーではない）・公開鍵の形の誤り
 */
function isJwksUnavailable(error: unknown): boolean {
  if (!(error instanceof errors.JOSEError)) {
    return true;
  }
  return (
    error instanceof errors.JWKSTimeout ||
    error instanceof errors.JWKSInvalid ||
    error.code === "ERR_JOSE_GENERIC"
  );
}

function errorDetail(error: unknown): string {
  if (error instanceof errors.JOSEError) {
    return error.code;
  }
  return error instanceof Error ? error.name : "unknown";
}

/**
 * Access の JWT を確かめ、認証した人を返す。失敗しても例外は投げない。
 * `jwks` はテストで公開鍵を差し替えるときに渡す（省略するとチームの公開鍵を取得する）
 */
export async function verifyAccessIdentity(
  token: string | undefined,
  config: AccessConfig | null,
  jwks?: JWTVerifyGetKey,
): Promise<AccessIdentity> {
  if (!config) {
    return { ok: false, reason: "not-configured" };
  }
  if (!token) {
    return { ok: false, reason: "missing" };
  }
  try {
    const { payload } = await jwtVerify(
      token,
      jwks ?? getAccessJwks(config.issuer),
      {
        issuer: config.issuer,
        audience: config.audiences,
        algorithms: ["RS256"],
        requiredClaims: ["exp"],
        clockTolerance: CLOCK_TOLERANCE_SECONDS,
      },
    );
    const email = typeof payload.email === "string" ? payload.email : null;
    // サービストークンの JWT は email の代わりに common_name（Client ID）を持つ
    const serviceTokenClientId =
      typeof payload.common_name === "string" ? payload.common_name : null;
    if (!email && !serviceTokenClientId) {
      return { ok: false, reason: "invalid", detail: "no-identity" };
    }
    return {
      ok: true,
      email,
      serviceTokenClientId: email ? null : serviceTokenClientId,
    };
  } catch (error) {
    return {
      ok: false,
      reason: isJwksUnavailable(error) ? "unverifiable" : "invalid",
      detail: errorDetail(error),
    };
  }
}
