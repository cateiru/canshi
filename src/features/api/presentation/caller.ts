import type { OperationCaller } from "@/features/external-access/presentation/operations/context";

/** エラーの文言に使う、API トークンの呼び方 */
export const API_CALLER: OperationCaller = {
  name: "このトークン",
  settings: "設定の「外部接続」の「APIトークン」",
  howToAllow:
    "CANSHI の設定の「外部接続」の「APIトークン」で、トークンに許可してください",
};
