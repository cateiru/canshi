import type { EmailNotification } from "./emailMessage";

/** ユーザーにまだメールで送っていないお知らせと、宛先 */
export type UnsentEmail = {
  address: string;
  notifications: (EmailNotification & { id: string })[];
};

/** 予約されたテストメールと、宛先 */
export type EmailTestRequest = { address: string; requestedAt: Date };

/**
 * メールを 1 通送る前の確保の結果。`sendId` は、1 日に送る上限（`MAX_EMAILS_PER_DAY`）から取った枠の ID。
 * - `unavailable`：確保するものがなかった（ほかの実行が先に確保した・メールをオフにしたなど）
 * - `limit-reached`：直近 24 時間に上限まで送っている
 */
export type EmailClaim<T = unknown> =
  | ({ status: "claimed"; sendId: string } & T)
  | { status: "unavailable" | "limit-reached" };

/**
 * メールで送ったお知らせと、テストメールの予約の保存先。実装は
 * `../infrastructure/emailDeliveryRepository.ts`。
 *
 * 送る対象は、メールでも受け取るユーザーが参照できる未対応のお知らせのうち、メールをオンにした後、
 * `EMAIL_MAX_AGE_HOURS` 以内に未対応になったもの（延期したものは期日が来たとき）だけにする
 */
export interface EmailDeliveryRepository {
  /**
   * 受け付けられなかったメールの枠だけを返す。お知らせ・テストメールの予約は確保したままにし、次の
   * スケジュール実行で送り直さない
   */
  cancelSend(sendId: string): Promise<void>;
  /** 24 時間を過ぎて、上限の数に入らなくなった枠を消す */
  deleteExpiredSends(now: Date): Promise<void>;
  /** 送る対象のお知らせがあるユーザーの ID を、待っている時間の長い順に `limit` 件まで返す */
  listRecipientIds(now: Date, limit: number): Promise<string[]>;
  /** テストメールを予約しているユーザーの ID を、予約の古い順に `limit` 件まで返す */
  listTestRecipientIds(now: Date, limit: number): Promise<string[]>;
  /** ユーザーへ送るお知らせと宛先。送るものがなければ null */
  findUnsentEmail(userId: string, now: Date): Promise<UnsentEmail | null>;
  /**
   * お知らせを送る前に、お知らせと送信の枠をまとめて確保し、確保できたお知らせの ID を返す。ほかの実行が
   * 先に確保したもの・読んだ後に対応済みや延期になったもの・メールをオフにしたユーザーのものは確保しない。
   * 途中で失敗したときは、どちらも確保しない
   */
  claim(
    userId: string,
    notificationIds: string[],
    now: Date,
  ): Promise<EmailClaim<{ notificationIds: string[] }>>;
  /** 送れなかったお知らせと枠の確保を解き、次のスケジュール実行で送り直せるようにする */
  release(
    sendId: string,
    userId: string,
    notificationIds: string[],
  ): Promise<void>;
  /** ユーザーのテストメールの予約。期限が切れたものは返さない */
  findTestRequest(userId: string, now: Date): Promise<EmailTestRequest | null>;
  /**
   * テストメールを送る前に、予約を消して送信の枠を取る。ほかの実行が先に消していたら `unavailable`。
   * 途中で失敗したときは、予約を残す
   */
  claimTestRequest(
    userId: string,
    requestedAt: Date,
    now: Date,
  ): Promise<EmailClaim>;
  /**
   * 送れなかったテストメールの枠を返し、予約を戻す。その間に予約し直されていたら、新しい予約を残す
   */
  restoreTestRequest(
    sendId: string,
    userId: string,
    requestedAt: Date,
  ): Promise<void>;
}
