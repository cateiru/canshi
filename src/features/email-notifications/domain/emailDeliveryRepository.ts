import type { EmailNotification } from "./emailMessage";

/** ユーザーにまだメールで送っていないお知らせと、宛先 */
export type UnsentEmail = {
  address: string;
  notifications: (EmailNotification & { id: string })[];
};

/** 予約されたテストメールと、宛先 */
export type EmailTestRequest = { address: string; requestedAt: Date };

/**
 * メールで送ったお知らせと、テストメールの予約の保存先。実装は
 * `../infrastructure/emailDeliveryRepository.ts`。
 *
 * 送る対象は、メールでも受け取るユーザーが参照できる未対応のお知らせのうち、メールをオンにした後、
 * `EMAIL_MAX_AGE_HOURS` 以内に未対応になったもの（延期したものは期日が来たとき）だけにする
 */
export interface EmailDeliveryRepository {
  /**
   * メールを 1 通送る前に、1 日に送る上限（`MAX_EMAILS_PER_DAY`）の枠を 1 つ取り、枠の ID を返す。
   * 直近 24 時間に上限まで送っていたら null
   */
  reserveSend(now: Date): Promise<string | null>;
  /** 受け付けられなかったメールの枠を返す */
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
   * お知らせを送る前に確保し、確保できたお知らせの ID を返す。ほかの実行が先に確保したもの・読んだ後に
   * 対応済みや延期になったもの・メールをオフにしたユーザーのものは確保しない
   */
  claim(
    userId: string,
    notificationIds: string[],
    now: Date,
  ): Promise<string[]>;
  /** 送れなかったお知らせの確保を解き、次のスケジュール実行で送り直せるようにする */
  release(userId: string, notificationIds: string[]): Promise<void>;
  /** ユーザーのテストメールの予約。期限が切れたものは返さない */
  findTestRequest(userId: string, now: Date): Promise<EmailTestRequest | null>;
  /** テストメールの予約を、送る前に消す。ほかの実行が先に消していたら false */
  claimTestRequest(userId: string, requestedAt: Date): Promise<boolean>;
  /** 送れなかったテストメールの予約を戻す。その間に予約し直されていたら、新しい予約を残す */
  restoreTestRequest(userId: string, requestedAt: Date): Promise<void>;
}
