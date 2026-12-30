/**
 * 受診理由がワクチンの接種を表しているか。「ワクチン」を含めばそうみなす。
 * 接種からの月数を、ハイライトで伝えるために使う
 */
export function isVaccineVisitReason(reason: string): boolean {
  return reason.includes("ワクチン");
}
