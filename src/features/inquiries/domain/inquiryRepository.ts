/**
 * お問い合わせの保存先。実装は `../infrastructure/inquiryRepository.ts`
 */
export interface InquiryRepository {
  /**
   * お問い合わせを作り、最初のメッセージ（`body`）を追加して、お問い合わせの ID を返す。
   * ユーザーの返信を待っているお問い合わせが `maxAwaiting` 件に達していれば、作らずに null。
   * 上限の判定と追加は 1 つの batch の文の中で行う
   */
  createWithinLimit(
    userId: string,
    body: string,
    maxAwaiting: number,
  ): Promise<string | null>;
  /**
   * ユーザーのお問い合わせに、続きのメッセージを追加する。お問い合わせが見つからない、または
   * そのユーザーのものでなければ追加せずに false。持ち主の確認は書き込みの文の中で行う。
   * 追加したら、同じ batch で、そのお問い合わせへの返信を知らせる未対応の通知
   * （`inquiry_replied`）を完了にする
   */
  addUserMessage(
    inquiryId: string,
    userId: string,
    body: string,
  ): Promise<boolean>;
}
