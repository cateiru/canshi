import { Badge } from "@/components/ui";
import { formatDateTimeUtc, getNaiveUtcNow } from "@/features/shared/datetime";
import { API_TOKEN_EXPIRATION_LABEL } from "../domain/labels";
import type { ApiTokenFieldsFragment } from "./apiTokens.generated";
import styles from "./describeApiToken.module.css";

/** API トークンの、有効期限・使った日時・発行した日時の表示。期限が切れていれば、そのことも表示する */
export function describeApiToken({
  expiresAt,
  isExpired,
  lastUsedAt,
  createdAt,
}: ApiTokenFieldsFragment) {
  return {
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
