import {
  type DocumentNode,
  getOperationAST,
  introspectionFromSchema,
  Kind,
  lexicographicSortSchema,
  printSchema,
  type SelectionSetNode,
} from "graphql";
import type { Plugin } from "graphql-yoga";
import type { RecordActor } from "@/db/schema";
import type {
  GraphqlContext,
  GraphqlEnv,
} from "@/features/graphql/presentation/context";
import {
  AppGraphqlError,
  graphqlErrorResponse,
} from "@/features/graphql/presentation/errors";
import { isJsonRequest } from "@/features/graphql/presentation/requestGuard";
import { createGraphqlSchema } from "@/features/graphql/presentation/schema";
import { createGraphqlServer } from "@/features/graphql/presentation/server";
import type { Defer } from "@/features/shared/defer";
import { logError } from "@/features/shared/logError";
import { originFromHeaders } from "@/features/shared/requestOrigin";
import {
  API_GRAPHQL_PATH,
  MAX_MUTATIONS_PER_REQUEST,
} from "../domain/endpoint";
import {
  type ApiCaller,
  authenticateApiToken,
  deferApiAccessLog,
} from "./authenticate";
import { WRITE_NOT_ALLOWED_MESSAGE } from "./messages";
import { API_RESTRICTION } from "./restriction";

/** 実行しているリクエストの、トークンの権限と、Query・Mutation の項目の名前（アクセス履歴に残す） */
type ApiRequestState = { canWrite: boolean; fields: readonly string[] };

/** Yoga は context を作り直すため、リクエストごとに作って渡す `actor` で覚えておく */
const requestStates = new WeakMap<RecordActor, ApiRequestState>();

const operationPlugin: Plugin<GraphqlContext> = {
  onExecute({ args, setResultAndStopExecution }) {
    const operation = getOperationAST(args.document, args.operationName);
    if (!operation) {
      return;
    }
    const state = requestStates.get(args.contextValue.actor);
    // 権限がわからないまま、確認なしで通さない
    if (!state) {
      throw new Error("API トークンの権限がわからないリクエストです");
    }
    state.fields = rootFieldNames(operation.selectionSet, args.document);
    const error =
      operation.operation === "mutation" ? rejectMutation(state) : null;
    if (error) {
      setResultAndStopExecution({ errors: [error] });
    }
  },
};

/** 書き込みを断る理由。トークンの権限は、ここだけで確かめる */
function rejectMutation({
  canWrite,
  fields,
}: ApiRequestState): AppGraphqlError | null {
  if (!canWrite) {
    return new AppGraphqlError("FORBIDDEN", WRITE_NOT_ALLOWED_MESSAGE);
  }
  return fields.length > MAX_MUTATIONS_PER_REQUEST
    ? new AppGraphqlError(
        "QUERY_TOO_COMPLEX",
        `1 回のリクエストで行える書き込みは、${MAX_MUTATIONS_PER_REQUEST} 件までです`,
      )
    : null;
}

/**
 * 操作の直下の項目の名前。利用者が付けた別名ではなく、スキーマの名前を返す（検証した後なので、必ずスキーマにある）。
 *
 * 同じフラグメントは、GraphQL の実行と同じく 1 回だけ数える。参照のたびに展開すると、互いに 2 回ずつ参照する
 * フラグメントを重ねた短いクエリで、数が指数的に増える
 */
function rootFieldNames(
  { selections }: SelectionSetNode,
  document: DocumentNode,
  visited = new Set<string>(),
): string[] {
  return selections.flatMap((selection) => {
    if (selection.kind === Kind.FIELD) {
      return [selection.name.value];
    }
    if (selection.kind === Kind.INLINE_FRAGMENT) {
      return rootFieldNames(selection.selectionSet, document, visited);
    }
    const name = selection.name.value;
    if (visited.has(name)) {
      return [];
    }
    visited.add(name);
    const fragment = document.definitions.find(
      (definition) =>
        definition.kind === Kind.FRAGMENT_DEFINITION &&
        definition.name.value === name,
    );
    return fragment?.kind === Kind.FRAGMENT_DEFINITION
      ? rootFieldNames(fragment.selectionSet, document, visited)
      : [];
  });
}

/** 画面だけを使っているときに作らずに済むよう、はじめて API が呼ばれたときに作る */
let api: ReturnType<typeof createApi> | undefined;

function createApi() {
  const schema = createGraphqlSchema(API_RESTRICTION);
  return {
    schema,
    server: createGraphqlServer(schema, {
      path: API_GRAPHQL_PATH,
      plugins: [operationPlugin],
    }),
  };
}

let sdl: string | undefined;
let introspection: string | undefined;

/** 公開しているスキーマ。リポジトリの `schema.external.graphql` と同じもの */
export function apiSchemaSdl(): string {
  api ??= createApi();
  sdl ??= `${printSchema(lexicographicSortSchema(api.schema))}\n`;
  return sdl;
}

/** 公開しているスキーマの、イントロスペクションの応答と同じ形の JSON */
export function apiSchemaIntrospection(): string {
  api ??= createApi();
  introspection ??= JSON.stringify({
    data: introspectionFromSchema(api.schema),
  });
  return introspection;
}

/**
 * 外部接続の API（`/api/v2/graphql`）のリクエストを処理する。API トークンで認証し、画面と同じリゾルバーを、
 * トークンを発行したユーザーとして実行する。認証できたリクエストは、結果によらずアクセス履歴に残す
 */
export async function handleApiGraphqlRequest(
  request: Request,
  env: GraphqlEnv,
  defer: Defer,
): Promise<Response> {
  if (request.method !== "POST") {
    return graphqlErrorResponse("METHOD_NOT_ALLOWED", { Allow: "POST" });
  }
  const accessedAt = new Date();
  const authenticated = await authenticateApiToken(
    request.headers,
    env,
    accessedAt,
  );
  if ("rejection" in authenticated) {
    const { code, headers, message } = authenticated.rejection;
    return graphqlErrorResponse(code, headers, message);
  }
  const { caller } = authenticated;
  const { response, fields } = await execute(request, caller, env, defer);
  deferApiAccessLog(
    defer,
    request,
    {
      tokenId: caller.id,
      // どの操作でも URL が同じため、実行した項目の名前を添える
      path: [API_GRAPHQL_PATH, fields.join(",")].filter(Boolean).join("#"),
      status: response.status,
      accessedAt,
    },
    env.DB,
  );
  return response;
}

async function execute(
  request: Request,
  { id, user, canWrite }: ApiCaller,
  env: GraphqlEnv,
  defer: Defer,
): Promise<{ response: Response; fields: readonly string[] }> {
  if (!isJsonRequest(request.headers)) {
    return {
      response: graphqlErrorResponse("UNSUPPORTED_MEDIA_TYPE"),
      fields: [],
    };
  }
  const actor = { userId: user.id, mcpClientId: null, apiTokenId: id };
  const state: ApiRequestState = { canWrite, fields: [] };
  requestStates.set(actor, state);
  try {
    api ??= createApi();
    const response = await api.server.fetch(request, {
      user,
      actor,
      session: null,
      env,
      defer,
      origin: originFromHeaders(request.headers),
    });
    response.headers.set("Cache-Control", "private, no-store");
    return { response, fields: state.fields };
  } catch (error) {
    // 応答を待たずに接続を切ったときも例外になる。サーバーの不具合ではないため、残さない
    if (!request.signal.aborted) {
      logError("API のリクエストの処理に失敗しました", error);
    }
    return {
      response: graphqlErrorResponse("INTERNAL_SERVER_ERROR"),
      fields: [],
    };
  }
}
