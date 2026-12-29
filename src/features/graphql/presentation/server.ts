import type { GraphQLSchema } from "graphql";
import { createYoga, type Plugin } from "graphql-yoga";
import type { GraphqlContext } from "./context";
import { maskGraphqlError } from "./errors";
import { MAX_REQUEST_BODY_BYTES, PARSE_OPTIONS } from "./limits";

/** 画面・スマホアプリ用の GraphQL のパス。外部接続の API は `src/features/api/domain/endpoint.ts` にある */
export const GRAPHQL_PATH = "/api/app/graphql";

/** 開発用の画面（GraphiQL）を出すか。開発環境（開発サーバー・`wrangler dev`）だけで出す */
export const isGraphiqlEnabled = process.env.NODE_ENV === "development";

const limitParserPlugin: Plugin = {
  onParse({ parseFn, setParseFn }) {
    setParseFn((source, options) =>
      parseFn(source, { ...options, ...PARSE_OPTIONS }),
    );
  },
};

/**
 * GraphQL を実行するサーバー（Yoga）を作る。ログイン・トークンの確認は、呼び出し元（`./handler.ts` など）で先に済ませる
 */
export function createGraphqlServer(
  schema: GraphQLSchema,
  {
    path = GRAPHQL_PATH,
    plugins = [],
  }: { path?: string; plugins?: readonly Plugin<GraphqlContext>[] } = {},
) {
  return createYoga<GraphqlContext>({
    schema,
    graphqlEndpoint: path,
    // 既定では、どの Origin にも Cookie 付きの読み取りを許可する応答を返す。別のサイトからは使わせない
    cors: false,
    graphiql: isGraphiqlEnabled,
    landingPage: false,
    // ファイルは GraphQL で送らない（`/api/media/uploads` を使う）
    multipart: false,
    maxRequestBodySize: MAX_REQUEST_BODY_BYTES,
    maskedErrors: { maskError: maskGraphqlError },
    // Yoga は例外を console に出すため止め、`maskGraphqlError` から `logError` で残す
    logging: false,
    requestId: false,
    // Yoga は環境によって独自の Response を作るため、Hono がそのまま返せる標準のものを使わせる
    fetchAPI: { Response },
    plugins: [limitParserPlugin, ...plugins],
  });
}
