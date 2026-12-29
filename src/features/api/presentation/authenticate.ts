import {
  RATE_LIMITED_MESSAGE,
  type RateLimitScope,
} from "@/features/rate-limits/domain/rateLimitPolicy";
import {
  isRateLimited,
  type RateLimitEnv,
} from "@/features/rate-limits/infrastructure/rateLimiter";
import { rateLimitedHeaders } from "@/features/rate-limits/presentation/responses";
import type { Defer } from "@/features/shared/defer";
import { logError } from "@/features/shared/logError";
import { recordApiAccess } from "../application/mutations";
import { isApiTokenExpired, readBearerToken } from "../domain/apiToken";
import {
  type ApiTokenAccess,
  findApiTokenAccess,
} from "../infrastructure/queries";

const RATE_LIMIT_SCOPE: RateLimitScope = "api";

/** 新しい API（`/api/v2`）で使えるトークン */
export type ApiCaller = Pick<ApiTokenAccess, "id" | "user"> & {
  canWrite: boolean;
};

/** 使えないトークンのリクエストを断る理由。応答の形は、呼び出し元で決める */
export type ApiRejection = {
  code: "UNAUTHENTICATED" | "RATE_LIMITED";
  message: string;
  headers: Record<string, string>;
};

/**
 * `Authorization: Bearer` の API トークンを確かめる。Cookie は見ない。
 * トークンのユーザーごとに数え、短い時間に集中したら断る（`src/features/rate-limits`）
 */
export async function authenticateApiToken(
  headers: Headers,
  env: { DB: D1Database } & RateLimitEnv,
  now: Date,
): Promise<{ caller: ApiCaller } | { rejection: ApiRejection }> {
  const value = readBearerToken(headers.get("Authorization"));
  if (!value) {
    return unauthenticated(
      "API トークンを Authorization ヘッダーに「Bearer <トークン>」の形で指定してください",
    );
  }
  const token = await findApiTokenAccess(value, env.DB);
  if (!token) {
    return unauthenticated("API トークンが正しくないか、削除されています");
  }
  if (isApiTokenExpired(token, now)) {
    return unauthenticated(
      "API トークンの有効期限が切れています。新しいトークンを発行してください",
    );
  }
  const { id, user, canWrite } = token;
  if (canWrite === null) {
    return unauthenticated(
      "このトークンは、前の版の API（/api/v1）のものです。CANSHI の設定の「外部接続」の「APIトークン」で、新しいトークンを発行してください",
    );
  }
  if (await isRateLimited(RATE_LIMIT_SCOPE, { userId: user.id }, { env })) {
    return {
      rejection: {
        code: "RATE_LIMITED",
        message: RATE_LIMITED_MESSAGE,
        headers: rateLimitedHeaders(),
      },
    };
  }
  return { caller: { id, user, canWrite } };
}

function unauthenticated(message: string): { rejection: ApiRejection } {
  return {
    rejection: {
      code: "UNAUTHENTICATED",
      message,
      headers: { "WWW-Authenticate": "Bearer" },
    },
  };
}

/**
 * 使えるトークンのリクエストを、応答の後にアクセス履歴に残す。レート制限で断ったリクエストは、D1 への書き込みを
 * 増やさないよう残さない
 */
export function deferApiAccessLog(
  defer: Defer,
  { headers, method }: Request,
  access: { tokenId: string; path: string; status: number; accessedAt: Date },
  d1: D1Database,
): void {
  defer(async () => {
    try {
      await recordApiAccess(
        access.tokenId,
        {
          method,
          path: access.path,
          status: access.status,
          // Cloudflare が付ける、送信元の IP アドレス（クライアントが送った値は上書きされる）
          ipAddress: headers.get("CF-Connecting-IP"),
          userAgent: headers.get("User-Agent"),
        },
        access.accessedAt,
        d1,
      );
    } catch (error) {
      logError("API のアクセス履歴の記録に失敗しました", error);
    }
  });
}
