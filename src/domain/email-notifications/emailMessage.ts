import { oneClickUnsubscribePath, unsubscribePagePath } from "./unsubscribe";

/** メールに載せるお知らせの中身 */
export type EmailNotification = { title: string; body: string; url: string };

/**
 * 送るメールの中身。HTML のメールを表示しないメールアプリのため、同じ内容のテキストの本文も付ける
 * （multipart/alternative）
 */
export type EmailMessageContent = {
  subject: string;
  /** テキストの本文 */
  text: string;
  /** HTML の本文に載せる中身。HTML にするのは infrastructure の `renderEmailHtml`（`@canshi/email` のテンプレート） */
  html: EmailHtmlContent;
  /**
   * メールアプリの「配信停止」で使う URL（`List-Unsubscribe`）。止める操作がないと迷惑メールとして
   * 報告されやすく、報告されたアドレスにはログインのコードのメールも届かなくなるため付ける
   */
  oneClickUnsubscribeUrl: string;
};

/**
 * HTML の本文に載せる中身。`template` で、`@canshi/email` のどのテンプレートで HTML にするかを決める。
 * URL はすべてオリジン付きにする
 */
export type EmailHtmlContent =
  | {
      template: "notification";
      /** 並べる順のお知らせ。見出しは 1 行にする */
      notifications: [EmailNotification, ...EmailNotification[]];
      appUrl: string;
      unsubscribeUrl: string;
    }
  | { template: "test"; appUrl: string; unsubscribeUrl: string };

/** メールに載せる URL を作るための値 */
export type EmailLinkParams = {
  /** アプリのオリジン */
  origin: string;
  /** 宛先のユーザーのメールを止めるトークン（`src/features/email-notifications/infrastructure/unsubscribeToken.ts`） */
  unsubscribeToken: string;
};

/** 件名は 1 行にする。ねこの名前などに改行が入っていても、ヘッダーが壊れないようにする */
function toSingleLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function unsubscribePageUrl({
  origin,
  unsubscribeToken,
}: EmailLinkParams): string {
  return new URL(unsubscribePagePath(unsubscribeToken), origin).toString();
}

/**
 * テキストの本文の最後に、配信停止の案内を付ける。HTML の本文（`@canshi/email` の `EmailLayout`）にも
 * 同じことを書いているため、変えるときは両方をそろえる
 */
function withFooter(body: string, links: EmailLinkParams): string {
  return `${body}

――――――――――
このメールは、CANSHI の通知設定で「メールでも受け取る」をオンにしている方にお送りしています。
受け取りをやめるときは、次のページで止めてください。ログインはいりません。
${unsubscribePageUrl(links)}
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
  const [first, ...rest] = notifications.map(
    ({ title, body, url }): EmailNotification => ({
      title: toSingleLine(title),
      body,
      url: new URL(url, links.origin).toString(),
    }),
  );
  const items: [EmailNotification, ...EmailNotification[]] = [first, ...rest];
  const body = items
    .map(({ title, body, url }) => `■ ${title}\n${body}\n${url}`)
    .join("\n\n");
  return {
    subject:
      rest.length === 0
        ? first.title
        : `${first.title} ほか${rest.length}件のお知らせ`,
    text: withFooter(body, links),
    html: {
      template: "notification",
      notifications: items,
      appUrl: links.origin,
      unsubscribeUrl: unsubscribePageUrl(links),
    },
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
    html: {
      template: "test",
      appUrl: links.origin,
      unsubscribeUrl: unsubscribePageUrl(links),
    },
    oneClickUnsubscribeUrl: oneClickUnsubscribeUrl(links),
  };
}
