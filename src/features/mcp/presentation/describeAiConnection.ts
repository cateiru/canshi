import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { formatDateTimeUtc, getNaiveUtcNow } from "@/features/shared/datetime";
import type { AiConnectionFieldsFragment } from "./aiConnections.generated";
import { getMcpClientAppIcon } from "./clientIcons";

/** アプリが名前を名乗っていないときの表示 */
const UNNAMED_CLIENT = "（名前がありません）";

/**
 * 最後に使った日時の記録が無いときの表示。記録を始める前から使っている接続も
 * 含まれるため、まだ使っていないとは書かない
 */
const NO_LAST_USED_AT = "記録がありません";

/** AI のアプリとの接続の、名前・アイコン・日時の表示 */
export function describeAiConnection({
  clientName,
  app,
  connectedAt,
  lastUsedAt,
}: AiConnectionFieldsFragment) {
  return {
    clientName: clientName ?? UNNAMED_CLIENT,
    Icon: getMcpClientAppIcon(app && fromGraphqlEnum(app)),
    connectedAt: formatDateTime(connectedAt),
    lastUsedAt: lastUsedAt ? formatDateTime(lastUsedAt) : NO_LAST_USED_AT,
  };
}

function formatDateTime(dateTime: string): string {
  return formatDateTimeUtc(getNaiveUtcNow(new Date(dateTime)));
}
