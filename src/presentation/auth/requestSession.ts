import { getSession, refreshSession } from "@/infrastructure/auth/sessions";
import { readSessionCookies, sessionSetCookies } from "./sessionCookies";

/** リクエストを送った端末のログイン */
export type RequestSession = NonNullable<
  Awaited<ReturnType<typeof getSession>>
>;

type Authentication = {
  /** ログインしていなければ null */
  session: RequestSession | null;
  /** トークンを作り直したとき、応答に付ける `Set-Cookie`。作り直していなければ空 */
  setCookies: string[];
};

/**
 * リクエストのログインを確かめる。スマホアプリは `Authorization: Bearer <セッショントークン>` で、ブラウザは Cookie で送る。
 * `Authorization` があるときは、形が正しくなくても Cookie を見ない（送る側が使うつもりのない Cookie で通さないため）。
 *
 * ブラウザのセッショントークンがない・期限が切れているときは、リフレッシュトークンで 2 つとも作り直す。画像の読み込みや
 * ページの移動でも続けて使えるよう、作り直すための経路は分けずに、ログインを確かめるところで行う。
 * 返した `setCookies` は、必ず応答に付ける（`withSetCookies`）。付けないと、ブラウザは古いトークンを持ち続け、
 * しばらくするとログアウトになる
 */
export async function authenticateRequest(
  request: Request,
  d1: D1Database,
): Promise<Authentication> {
  const authorization = request.headers.get("Authorization");
  if (authorization !== null) {
    const token = /^Bearer +(\S+)$/i.exec(authorization.trim())?.[1];
    return {
      session: token ? await getSession(token, d1) : null,
      setCookies: [],
    };
  }

  const { token, refreshToken } = readSessionCookies(request);
  const session = token ? await getSession(token, d1) : null;
  if (session || !refreshToken) {
    return { session, setCookies: [] };
  }
  const tokens = await refreshSession(refreshToken, d1);
  return tokens
    ? {
        session: await getSession(tokens.token, d1),
        setCookies: sessionSetCookies(tokens, request.url),
      }
    : { session: null, setCookies: [] };
}

/**
 * 作り直したトークンの `Set-Cookie` を応答に付ける。同じ応答でログアウトしたときに Cookie が残らないよう、
 * 応答に初めからある `Set-Cookie` より前に置く（ブラウザは、同じ名前なら後のものを使う）
 */
export function withSetCookies(
  response: Response,
  setCookies: string[],
): Response {
  if (setCookies.length === 0) {
    return response;
  }
  // リダイレクトなどの応答のヘッダーは書き換えられないため、作り直す
  const copied = new Response(response.body, response);
  const ownCookies = copied.headers.getSetCookie();
  copied.headers.delete("Set-Cookie");
  for (const cookie of [...setCookies, ...ownCookies]) {
    copied.headers.append("Set-Cookie", cookie);
  }
  // 写真のように長く残してよい応答でも、トークンを含むものは残さない
  copied.headers.set("Cache-Control", "private, no-store");
  return copied;
}

/**
 * リクエストのログインを確かめて `respond` に渡す（ログインしていなければ null）。トークンを作り直したときは、
 * `respond` の応答に新しい Cookie を付ける
 */
export async function respondWithSession(
  request: Request,
  d1: D1Database,
  respond: (session: RequestSession | null) => Response | Promise<Response>,
): Promise<Response> {
  const { session, setCookies } = await authenticateRequest(request, d1);
  return withSetCookies(await respond(session), setCookies);
}
