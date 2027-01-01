import type { RecordActor, User } from "@/db/schema";
import type { DevelopmentLoginEnv } from "@/infrastructure/auth/developmentLogin";
import type { EmailEnv } from "@/infrastructure/email-notifications/emailSender";
import type { HighlightCacheEnv } from "@/infrastructure/highlights/cache";
import type { MediaEnv } from "@/infrastructure/media/storage";
import type { RateLimitEnv } from "@/infrastructure/rate-limits/rateLimiter";
import type { RecordExportWorkflowEnv } from "@/infrastructure/record-exports/workflow";
import type { Defer } from "@/shared/defer";

/**
 * GraphQL のリゾルバーに渡す値。リクエストごとに作る。
 * ログインの確認は GraphQL を実行する前に済ませる（`./handler.ts`）ため、`user` は必ずある
 */
export interface GraphqlContext {
  /** ログイン中のユーザー。外部接続の API では、トークンを発行したユーザー */
  user: User;
  /** 記録を操作した人として残す、ユーザーとトークン */
  actor: RecordActor;
  /** リクエストを送った端末のログイン。外部接続の API では null */
  session: GraphqlSession | null;
  env: GraphqlEnv;
  /** 応答を返した後に行う処理を登録する */
  defer: Defer;
  /** アクセス先のオリジン（`https://canshi.app` など） */
  origin: string;
}

export interface GraphqlSession {
  /** この端末のログインの ID（`login_sessions.id`）。トークンを作り直しても変わらない */
  id: string;
  /** この端末のログインを削除した後に呼ぶ。応答で Cookie も消す（`./handler.ts`） */
  end: () => void;
}

/** GraphQL から使うバインディング。D1・R2 は、リゾルバーから application・queries の関数に渡す */
export type GraphqlEnv = MediaEnv &
  RateLimitEnv &
  EmailEnv &
  HighlightCacheEnv &
  DevelopmentLoginEnv &
  RecordExportWorkflowEnv;
