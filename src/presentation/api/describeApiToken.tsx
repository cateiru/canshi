import { Badge } from "@/components/ui";
import { API_TOKEN_EXPIRATION_LABEL } from "@/domain/api/labels";
import { formatDateTimeUtc, getNaiveUtcNow } from "@/features/shared/datetime";
import type { ApiTokenFieldsFragment } from "./apiTokens.generated";
import styles from "./describeApiToken.module.css";

/**
 * API トークンの、権限・有効期限・使った日時・発行した日時の表示。期限が切れたもの・前の版の API のものは、
 * 発行し直しが要るとわかるようにする
 */
export function describeApiToken({
  expiresAt,
  isExpired,
  canWrite,
  lastUsedAt,
  createdAt,
}: ApiTokenFieldsFragment) {
  return {
    permission:
      canWrite === null ? (
        <Badge color="warning">前の版の API 用（発行し直しが必要）</Badge>
      ) : canWrite ? (
        "読む・書く"
      ) : (
        "読む"
      ),
    expiry: expiresAt ? (
      <span className={styles.expiry}>
        {formatDateTime(expiresAt)}
        {isExpired ? <Badge color="error">期限切れ</Badge> : null}
      </span>
    ) : (
      API_TOKEN_EXPIRATION_LABEL.none
    ),
    lastUsedAt: lastUsedAt
      ? formatDateTime(lastUsedAt)
      : "まだ使われていません",
    createdAt: formatDateTime(createdAt),
  };
}

function formatDateTime(dateTime: string): string {
  return formatDateTimeUtc(getNaiveUtcNow(new Date(dateTime)));
}
