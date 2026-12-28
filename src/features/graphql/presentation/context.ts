import type { User } from "@/db/schema";
import type { DevelopmentLoginEnv } from "@/features/auth/infrastructure/developmentLogin";
import type { EmailEnv } from "@/features/email-notifications/infrastructure/emailSender";
import type { MediaEnv } from "@/features/media/infrastructure/storage";
import type { RateLimitEnv } from "@/features/rate-limits/infrastructure/rateLimiter";
import type { RecordExportWorkflowEnv } from "@/features/record-exports/infrastructure/workflow";
import type { Defer } from "@/features/shared/defer";

/**
 * GraphQL のリゾルバーに渡す値。リクエストごとに作る。
 * ログインの確認は GraphQL を実行する前に済ませる（`./handler.ts`）ため、`user` は必ずある
 */
export interface GraphqlContext {
  /** ログイン中のユーザー */
  user: User;
  /** リクエストを送った端末のログイン */
  session: GraphqlSession;
  env: GraphqlEnv;
  /** 応答を返した後に行う処理を登録する */
  defer: Defer;
  /** アクセス先のオリジン（`https://canshi.app` など） */
  origin: string;
}

export interface GraphqlSession {
  /** セッションのトークン。この端末のセッションを見分けるためだけに使い、応答・ログに出さない */
  token: string;
  /** この端末のセッションを削除した後に呼ぶ。応答で Cookie も消す（`./handler.ts`） */
  end: () => void;
}

/** GraphQL から使うバインディング。D1・R2 は、リゾルバーから application・queries の関数に渡す */
export type GraphqlEnv = MediaEnv &
  RateLimitEnv &
  EmailEnv &
  DevelopmentLoginEnv &
  RecordExportWorkflowEnv;
