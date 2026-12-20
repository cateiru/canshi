import { oneClickUnsubscribePath, unsubscribePagePath } from "./unsubscribe";

/** メールに載せるお知らせの中身 */
export type EmailNotification = { title: string; body: string; url: string };

/** 送るメールの中身。プレーンテキストだけにする */
export type EmailMessageContent = {
  subject: string;
  text: string;
  /**
   * メールアプリの「配信停止」で使う URL（`List-Unsubscribe`）。止める操作がないと迷惑メールとして
   * 報告されやすく、報告されたアドレスにはログインのコードのメールも届かなくなるため付ける
   */
  oneClickUnsubscribeUrl: string;
};

/** メールに載せる URL を作るための値 */
export type EmailLinkParams = {
  /** アプリのオリジン */
  origin: string;
  /** 宛先のユーザーのメールを止めるトークン（`../infrastructure/unsubscribeToken.ts`） */
  unsubscribeToken: string;
};

/** 件名は 1 行にする。ねこの名前などに改行が入っていても、ヘッダーが壊れないようにする */
function toSingleLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function withFooter(
  body: string,
  { origin, unsubscribeToken }: EmailLinkParams,
): string {
  return `${body}

――――――――――
このメールは、CANSHI の通知設定で「メールでも受け取る」をオンにしている方にお送りしています。
受け取りをやめるときは、次のページで止めてください。ログインはいりません。
${new URL(unsubscribePagePath(unsubscribeToken), origin)}
このメールには返信できません。
`;
}

function oneClickUnsubscribeUrl({
  origin,
  unsubscribeToken,
}: EmailLinkParams): string {
  return new URL(oneClickUnsubscribePath(unsubscribeToken), origin).toString();
}

/**
 * お知らせを 1 通にまとめたメールを作る。`notifications` は 1 件以上で、並べる順に渡す。
 * お知らせの URL はアプリの中のパスなので、`links.origin` を付けた URL にする
 */
export function buildNotificationEmail(
  notifications: readonly [EmailNotification, ...EmailNotification[]],
  links: EmailLinkParams,
): EmailMessageContent {
  const [first, ...rest] = notifications;
  const title = toSingleLine(first.title);
  const body = notifications
    .map(
      ({ title, body, url }) =>
        `■ ${toSingleLine(title)}\n${body}\n${new URL(url, links.origin)}`,
    )
    .join("\n\n");
  return {
    subject:
      rest.length === 0 ? title : `${title} ほか${rest.length}件のお知らせ`,
    text: withFooter(body, links),
    oneClickUnsubscribeUrl: oneClickUnsubscribeUrl(links),
  };
}

/** 通知設定で予約された、届くかを確かめるためのメールを作る。ねこの名前などは含めない */
export function buildTestEmail(links: EmailLinkParams): EmailMessageContent {
  return {
    subject: "テストメール",
    text: withFooter(
      "CANSHI からのお知らせは、このメールアドレスにこのように届きます。",
      links,
    ),
    oneClickUnsubscribeUrl: oneClickUnsubscribeUrl(links),
  };
}
