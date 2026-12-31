/**
 * 受診理由が嘔吐に関わるか。「吐」を含めばそうみなす（「嘔吐」「おう吐」「吐き気」「吐き戻し」など）。
 * 通院の前と後の嘔吐の回数を、ハイライトで伝えるために使う
 */
export function isVomitVisitReason(reason: string): boolean {
  return reason.includes("吐");
}
