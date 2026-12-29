import type { SymptomStatus } from "@/db/schema";

/** 症状の状態が変わったこと。作成したときの状態も 1 つに数え、状態の変わらない編集は含まない */
export type SymptomStatusChange = {
  /** 変わった後の状態 */
  status: SymptomStatus;
  /**
   * 症状を作成したときの状態か。最初の変化がこれでなければ、状態を残し始める前からある症状で、
   * その前の状態と変わった日はわからない
   */
  isInitial: boolean;
  /**
   * 変わった状態を保存した日時。発症日時（`onsetAt`）のような naive UTC ではなく実際の日時なので、
   * 発症日時と比べるときや日数を数えるときは `getNaiveUtcNow` でそろえる
   */
  changedAt: Date;
};
