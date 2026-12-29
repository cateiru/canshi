/*
 * 外部のプログラムから使う API（`/api/v2`）の URL
 */

/** GraphQL のエンドポイント。ブラウザで開くと、API を試す画面（GraphiQL）を表示する */
export const API_GRAPHQL_PATH = "/api/v2/graphql";
/** 公開しているスキーマ（SDL）。トークンなしで読める */
export const API_SCHEMA_PATH = "/api/v2/schema.graphql";
/** 公開しているスキーマを、イントロスペクションの結果の形（JSON）にしたもの。トークンなしで読める */
export const API_INTROSPECTION_PATH = "/api/v2/schema.json";
/** 記録に添付する写真・動画の、下書きのアップロード */
export const API_MEDIA_UPLOAD_PATH = "/api/v2/media/uploads";

/** 1 回のリクエストで行える書き込みの数。レート制限はリクエストの数で数えるため、まとめて書き込める数を抑える */
export const MAX_MUTATIONS_PER_REQUEST = 10;
