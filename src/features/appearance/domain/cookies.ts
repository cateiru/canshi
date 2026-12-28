import {
  ACCENT_COOKIE_NAME,
  ACCENTS,
  APPEARANCE_COOKIE_MAX_AGE_SECONDS,
  type Appearance,
  CONTRAST_COOKIE_NAME,
  CONTRASTS,
  DEFAULT_ACCENT,
  DEFAULT_CONTRAST,
  DEFAULT_FONT_SIZE,
  DEFAULT_THEME,
  FONT_SIZE_COOKIE_NAME,
  FONT_SIZES,
  isOneOf,
  THEME_COOKIE_NAME,
  THEMES,
} from "./preferences";

/** 見た目の設定ごとの、Cookie の名前と使える値。`<html>` の `data-*` には、キーと同じ名前（`dataset.fontSize`）で入れる */
const APPEARANCE_COOKIES: {
  key: keyof Appearance;
  name: string;
  values: readonly string[];
  defaultValue: string;
}[] = [
  {
    key: "theme",
    name: THEME_COOKIE_NAME,
    values: THEMES,
    defaultValue: DEFAULT_THEME,
  },
  {
    key: "accent",
    name: ACCENT_COOKIE_NAME,
    values: ACCENTS,
    defaultValue: DEFAULT_ACCENT,
  },
  {
    key: "contrast",
    name: CONTRAST_COOKIE_NAME,
    values: CONTRASTS,
    defaultValue: DEFAULT_CONTRAST,
  },
  {
    key: "fontSize",
    name: FONT_SIZE_COOKIE_NAME,
    values: FONT_SIZES,
    defaultValue: DEFAULT_FONT_SIZE,
  },
];

/**
 * 今の見た目の Cookie を、サーバーが付けたことを表す Cookie。ブラウザは、これがないときだけ付け直しを頼む
 * （`presentation/renewCookies.ts`）。
 *
 * - 前の版が付けた `HttpOnly` の Cookie は、ブラウザの JavaScript から読めず、上書きもできない。`Cookie` ヘッダーからは
 *   `HttpOnly` かどうかがわからないため、この印で見分ける
 * - Safari は、JavaScript で書いた Cookie を 7 日で消す。ブラウザで設定を変えるときはこの印を消し、次に
 *   ページを開いたときに、サーバーから長い期限で付け直してもらう
 */
const APPEARANCE_ISSUED_COOKIE_NAME = "canshi-appearance-issued";

/** 印の値。付け直す Cookie を増やしたときに変えると、もう付け直した端末でももう一度付け直す */
const APPEARANCE_ISSUED_VERSION = "2";

/** Cookie を付け直す URL。`POST` すると、今の Cookie を長い期限で付け直す */
export const COOKIE_RENEWAL_PATH = "/api/cookies/renewal";

/** Cookie（`read` で名前から値を読む）を、サーバーから付け直してもらう必要があるか */
export function needsCookieRenewal(
  read: (name: string) => string | undefined,
): boolean {
  return read(APPEARANCE_ISSUED_COOKIE_NAME) !== APPEARANCE_ISSUED_VERSION;
}

/** 保存してある見た目の設定。ないもの・知らない値は入れない */
export function readSavedAppearance(
  read: (name: string) => string | undefined,
): Partial<Appearance> {
  return Object.fromEntries(
    APPEARANCE_COOKIES.flatMap(({ key, name, values }) => {
      const value = read(name);
      return value !== undefined && isOneOf(values, value)
        ? [[key, value]]
        : [];
    }),
  );
}

function serializeCookie(name: string, value: string, maxAge: number): string {
  return `${name}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax`;
}

/** ブラウザで設定を 1 つ変えるときに、順に `document.cookie` へ書く値 */
export function changedAppearanceCookies<Key extends keyof Appearance>(
  key: Key,
  value: Appearance[Key],
): string[] {
  const { name } = APPEARANCE_COOKIES.find(
    (cookie) => cookie.key === key,
  ) as (typeof APPEARANCE_COOKIES)[number];
  return [
    serializeCookie(name, value, APPEARANCE_COOKIE_MAX_AGE_SECONDS),
    serializeCookie(APPEARANCE_ISSUED_COOKIE_NAME, "", 0),
  ];
}

/**
 * リクエストの Cookie（`read` で名前から値を読む）を見て、サーバーが付け直すときの `Set-Cookie` の値を返す。
 * 設定がなくても、もう一度頼まれないよう印は付ける
 */
export function reissuedAppearanceCookies(
  read: (name: string) => string | undefined,
): string[] {
  const saved = readSavedAppearance(read);
  return [
    ...APPEARANCE_COOKIES.flatMap(({ key, name }) => {
      const value = saved[key];
      return value === undefined
        ? []
        : [serializeCookie(name, value, APPEARANCE_COOKIE_MAX_AGE_SECONDS)];
    }),
    serializeCookie(
      APPEARANCE_ISSUED_COOKIE_NAME,
      APPEARANCE_ISSUED_VERSION,
      APPEARANCE_COOKIE_MAX_AGE_SECONDS,
    ),
  ];
}

/**
 * 最初の描画の前に、Cookie の設定を `<html>` の `data-*` へ入れるスクリプト。`<head>` の `<script>` に書く。
 *
 * サーバーがもう `data-*` を付けていて Cookie を読めないときは、サーバーの値を残す。どちらもなければ既定の値にする。
 * 関数を文字列にすると、本番のビルドで足された補助関数を参照して失敗するため（#1008）、単独で動く JavaScript を
 * 文字列で持つ
 */
export const applyAppearanceScript = `(() => {
  const data = document.documentElement.dataset;
  const saved = new Map(document.cookie.split("; ").map((cookie) => {
    const index = cookie.indexOf("=");
    return [cookie.slice(0, index), cookie.slice(index + 1)];
  }));
  for (const { key, name, values, defaultValue } of ${JSON.stringify(APPEARANCE_COOKIES)}) {
    const value = saved.get(name);
    if (values.includes(value)) {
      data[key] = value;
    } else if (!data[key]) {
      data[key] = defaultValue;
    }
  }
})();`;
