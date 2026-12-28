import type { CSSProperties } from "react";
import { Button, Heading, Section } from "react-email";
import { EmailLayout, type EmailLinks } from "../components/EmailLayout";
import { MultilineText } from "../components/MultilineText";
import { renderEmail } from "../render";
import { colors, fontSizes, lineHeights, radii } from "../theme";

/** メールに載せるお知らせ 1 件 */
export type EmailNotificationItem = {
  /** 見出し。改行を空白にして 1 行にしたもの */
  title: string;
  /** 本文 */
  body: string;
  /** お知らせを開く URL（オリジン付き） */
  url: string;
};

export type NotificationEmailProps = EmailLinks & {
  /** 並べる順のお知らせ。1 通にまとめて送るため、1 件以上 */
  notifications: readonly [EmailNotificationItem, ...EmailNotificationItem[]];
};

/** お知らせをまとめた見出し */
function headingOf(count: number): string {
  return count === 1
    ? "新しいお知らせがあります"
    : `新しいお知らせが${count}件あります`;
}

/**
 * お知らせを 1 通にまとめたメール。お知らせごとに、見出し・本文・アプリで開くボタンを並べる。
 * テキストの本文（src/features/email-notifications/domain/emailMessage.ts の `buildNotificationEmail`）と
 * 同じ内容を載せる
 */
export function NotificationEmail({
  notifications,
  ...links
}: NotificationEmailProps) {
  const [first] = notifications;
  return (
    <EmailLayout preview={first.body} {...links}>
      <Heading as="h1" style={styles.heading}>
        {headingOf(notifications.length)}
      </Heading>
      {notifications.map(({ title, body, url }, index) => (
        <Section
          // biome-ignore lint/suspicious/noArrayIndexKey: 並べ替えない固定のお知らせの並び
          key={index}
          style={index === 0 ? styles.firstItem : styles.item}
        >
          <Heading as="h2" style={styles.title}>
            {title}
          </Heading>
          <MultilineText style={styles.body}>{body}</MultilineText>
          <Button href={url} style={styles.button}>
            CANSHI で開く
          </Button>
        </Section>
      ))}
    </EmailLayout>
  );
}

/** お知らせのメールの HTML を作る */
export function renderNotificationEmail(props: NotificationEmailProps): string {
  return renderEmail(<NotificationEmail {...props} />);
}

const item = {
  paddingTop: "24px",
  marginTop: "24px",
  borderTop: `1px solid ${colors.divider}`,
} satisfies CSSProperties;

const styles = {
  heading: {
    margin: 0,
    color: colors.ink,
    fontSize: fontSizes.lg,
    fontWeight: 700,
    lineHeight: lineHeights.heading,
  },
  firstItem: {
    ...item,
    borderTop: "none",
    marginTop: "8px",
    paddingTop: "16px",
  },
  item,
  title: {
    margin: 0,
    color: colors.ink,
    fontSize: fontSizes.md,
    fontWeight: 700,
    lineHeight: lineHeights.heading,
  },
  body: {
    margin: "8px 0 16px",
    color: colors.inkMuted,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.body,
  },
  // アプリの主なボタン（packages/shared/src/ui/Button/Button.module.css の .primary）と同じ配色
  button: {
    padding: "12px 20px",
    backgroundColor: colors.ink,
    borderRadius: radii.base,
    color: colors.surface,
    fontSize: fontSizes.sm,
    fontWeight: 700,
  },
} satisfies Record<string, CSSProperties>;
