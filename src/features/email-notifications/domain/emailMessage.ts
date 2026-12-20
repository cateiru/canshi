import { NOTIFICATION_SETTINGS_PATH } from "./defaults";

/** メールに載せるお知らせの中身 */
export type EmailNotification = { title: string; body: string; url: string };

/** 送るメールの中身。プレーンテキストだけにする */
export type EmailMessageContent = {
  subject: string;
  text: string;
  /**
   * メールアプリの「配信停止」で開く URL（`List-Unsubscribe`）。止める操作がないと迷惑メールとして
   * 報告されやすく、報告されたアドレスにはログインのコードのメールも届かなくなるため付ける
   */
  unsubscribeUrl: string;
};

/** 件名は 1 行にする。ねこの名前などに改行が入っていても、ヘッダーが壊れないようにする */
function toSingleLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function withFooter(body: string, settingsUrl: string): string {
  return `${body}

――――――――――
このメールは、CANSHI の通知設定で「メールでも受け取る」をオンにしている方にお送りしています。
受け取りをやめるときは、通知設定でオフにしてください。
${settingsUrl}
このメールには返信できません。
`;
}

/**
 * お知らせを 1 通にまとめたメールを作る。`notifications` は 1 件以上で、並べる順に渡す。
 * お知らせの URL はアプリの中のパスなので、`origin` を付けた URL にする
 */
export function buildNotificationEmail(
  notifications: readonly [EmailNotification, ...EmailNotification[]],
  origin: string,
): EmailMessageContent {
  const [first, ...rest] = notifications;
  const title = toSingleLine(first.title);
  const settingsUrl = new URL(NOTIFICATION_SETTINGS_PATH, origin).toString();
  const body = notifications
    .map(
      ({ title, body, url }) =>
        `■ ${toSingleLine(title)}\n${body}\n${new URL(url, origin)}`,
    )
    .join("\n\n");
  return {
    subject:
      rest.length === 0 ? title : `${title} ほか${rest.length}件のお知らせ`,
    text: withFooter(body, settingsUrl),
    unsubscribeUrl: settingsUrl,
  };
}

/** 通知設定で予約された、届くかを確かめるためのメールを作る。ねこの名前などは含めない */
export function buildTestEmail(origin: string): EmailMessageContent {
  const settingsUrl = new URL(NOTIFICATION_SETTINGS_PATH, origin).toString();
  return {
    subject: "テストメール",
    text: withFooter(
      "CANSHI からのお知らせは、このメールアドレスにこのように届きます。",
      settingsUrl,
    ),
    unsubscribeUrl: settingsUrl,
  };
}
