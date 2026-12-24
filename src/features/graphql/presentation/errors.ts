import { GraphQLError } from "graphql";
import type { z } from "zod";
import { MEMORIAL_CAT_READ_ONLY_MESSAGE } from "@/features/cats/domain/memorial";
import {
  type FormValues,
  mergeFormValues,
} from "@/features/external-access/presentation/operations/formValues";
import { RATE_LIMITED_MESSAGE } from "@/features/rate-limits/domain/rateLimitPolicy";
import { logError } from "@/features/shared/logError";

/*
 * GraphQL のエラーの形。どの機能でも `errors[].extensions.code` に種類を入れ、入力のエラーは
 * `errors[].extensions.fieldErrors` に、項目の名前ごとの文言を入れる。スマホアプリも `code` で処理を分けるため、
 * 公開した後は、種類の名前と意味を変えない。
 *
 * クエリを実行した後のエラーは、HTTP のステータスを 200 のままにする（一部の項目だけが失敗することがあるため）。
 */

/** エラーの種類と、クエリを実行する前に断るときの HTTP のステータス */
export const GRAPHQL_ERROR_STATUS = {
  /** 入力のエラー。項目ごとの文言は `fieldErrors` に入れる */
  BAD_USER_INPUT: 400,
  /** 未ログイン・セッションの期限切れ */
  UNAUTHENTICATED: 401,
  /** 参照はできるが、その操作はできない */
  FORBIDDEN: 403,
  /** 存在しないか、参照できない。2 つは区別しない */
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  /** 今の状態と合わないため、操作できない */
  CONFLICT: 409,
  UNSUPPORTED_MEDIA_TYPE: 415,
  /** 短い時間に操作が集中している */
  RATE_LIMITED: 429,
  /** クエリが深すぎる・大きすぎる */
  QUERY_TOO_COMPLEX: 400,
  /** 想定外のエラー */
  INTERNAL_SERVER_ERROR: 500,
} as const;

export type GraphqlErrorCode = keyof typeof GRAPHQL_ERROR_STATUS;

/**
 * 項目の名前ごとの、入力のエラーの文言。明細のように、項目を持つものの一覧では、画面のフォームと同じ
 * 「一覧の名前.位置.項目の名前」（例：`items.0.givenAmountG`）にする
 */
export type GraphqlFieldErrors = Record<string, string[]>;

/**
 * 利用者に見せてよいエラー。リゾルバーからはこれだけを投げる。
 * これ以外の例外は、中身を隠して `INTERNAL_SERVER_ERROR` にする（`maskGraphqlError`）
 */
export class AppGraphqlError extends GraphQLError {
  constructor(
    code: GraphqlErrorCode,
    message: string,
    extensions: { fieldErrors?: GraphqlFieldErrors } = {},
  ) {
    super(message, { extensions: { code, ...extensions } });
  }
}

const INTERNAL_ERROR_MESSAGE =
  "サーバーでエラーが発生しました。時間をおいて、もう一度お試しください";

/** `label` は「ねこ」「記録」など。存在しないものと、参照できないものを同じ文言にする */
export function notFoundError(label: string) {
  return new AppGraphqlError("NOT_FOUND", `${label}が見つかりませんでした`);
}

/** メモリーへ移した猫の記録や設定を変えようとしたとき */
export function memorialCatError() {
  return new AppGraphqlError("FORBIDDEN", MEMORIAL_CAT_READ_ONLY_MESSAGE);
}

/** 発行・送信など、画面と同じ制限を付けた操作が、短い時間に集中したとき */
export function rateLimitedError() {
  return new AppGraphqlError("RATE_LIMITED", RATE_LIMITED_MESSAGE);
}

export function invalidInputError(
  fieldErrors: GraphqlFieldErrors,
  message = "入力内容を確認してください",
) {
  return new AppGraphqlError("BAD_USER_INPUT", message, { fieldErrors });
}

/**
 * 画面のフォームと同じ zod スキーマで入力を確かめ、確かめた値を返す。正しくなければ、
 * 画面と同じ文言を項目ごとに入れたエラーを投げる。真偽値と null は、フォームの値（チェックボックスの
 * `"on"`・空文字）に直してから確かめる。
 *
 * 編集では `base` に今の記録の値を渡す。省略した項目は今の値のまま、null にした項目は空にする
 */
export function parseGraphqlInput<Schema extends z.ZodType>(
  schema: Schema,
  input: object,
  base: FormValues = {},
): z.output<Schema> {
  const parsed = schema.safeParse(mergeFormValues(base, { ...input }));
  if (parsed.success) {
    return parsed.data;
  }
  const { fieldErrors, formErrors } = splitZodErrors(parsed.error);
  throw invalidInputError(fieldErrors, formErrors[0]);
}

/** zod のエラーを項目ごとに分ける。どの項目のものでもないエラーは `formErrors` に入れる */
function splitZodErrors(error: z.ZodError) {
  const fieldErrors: GraphqlFieldErrors = {};
  const formErrors: string[] = [];
  for (const { path, message } of error.issues) {
    if (path.length === 0) {
      formErrors.push(message);
      continue;
    }
    const [name, index, itemField] = path;
    const field =
      itemField === undefined
        ? String(name)
        : [name, index, itemField].map(String).join(".");
    fieldErrors[field] = [...(fieldErrors[field] ?? []), message];
  }
  return { fieldErrors, formErrors };
}

/**
 * 応答に載せるエラーを決める。載せてよいのは、`AppGraphqlError` と、クエリを実行する前に見つかった
 * クエリ・変数の誤りだけ。それ以外は、中身を隠してログに残す
 */
export function maskGraphqlError(error: unknown): GraphQLError {
  // リゾルバーが投げたものは、GraphQL のライブラリが `originalError` に入れて包む
  const original =
    error instanceof GraphQLError ? (error.originalError ?? error) : error;
  const path = error instanceof GraphQLError ? error.path : undefined;
  if (error instanceof GraphQLError) {
    if (original instanceof AppGraphqlError) {
      return error;
    }
    // 実行を始めた後のエラーは、どの項目で起きたか（path）を持つ。DB の値を型に変換できなかったときなど、
    // GraphQL のライブラリが作る文言にもデータが入りうるため、隠すほうに入れる
    if (original instanceof GraphQLError && !path) {
      error.extensions.code ??= "BAD_USER_INPUT" satisfies GraphqlErrorCode;
      return error;
    }
  }
  // path は利用者が付けた別名を含むため、文言には入れない
  logError("GraphQL の処理に失敗しました", original, { path });
  return new GraphQLError(INTERNAL_ERROR_MESSAGE, {
    path,
    nodes: error instanceof GraphQLError ? error.nodes : undefined,
    extensions: {
      code: "INTERNAL_SERVER_ERROR" satisfies GraphqlErrorCode,
    },
  });
}

const DEFAULT_MESSAGES = {
  UNAUTHENTICATED: "ログインが必要です",
  FORBIDDEN: "このサイトからは操作できません",
  METHOD_NOT_ALLOWED: "GraphQL は POST で送ってください",
  UNSUPPORTED_MEDIA_TYPE: "Content-Type を application/json にしてください",
  RATE_LIMITED: RATE_LIMITED_MESSAGE,
  INTERNAL_SERVER_ERROR: INTERNAL_ERROR_MESSAGE,
} as const satisfies Partial<Record<GraphqlErrorCode, string>>;

/** クエリを実行する前に断るときの応答。GraphQL のエラーと同じ形で返す */
export function graphqlErrorResponse(
  code: keyof typeof DEFAULT_MESSAGES,
  headers: Record<string, string> = {},
): Response {
  return Response.json(
    { errors: [{ message: DEFAULT_MESSAGES[code], extensions: { code } }] },
    {
      status: GRAPHQL_ERROR_STATUS[code],
      headers: { ...headers, "Cache-Control": "private, no-store" },
    },
  );
}
