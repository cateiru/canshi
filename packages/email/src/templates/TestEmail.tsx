import type { CSSProperties } from "react";
import { Heading, Text } from "react-email";
import { EmailLayout, type EmailLinks } from "../components/EmailLayout";
import { renderEmail } from "../render";
import { colors, fontSizes, lineHeights } from "../theme";

export type TestEmailProps = EmailLinks;

const MESSAGE =
  "CANSHI からのお知らせは、このメールアドレスにこのように届きます。";

/**
 * 通知設定で予約された、届くかを確かめるためのメール。ねこの名前などは含めない。
 * テキストの本文（src/features/email-notifications/domain/emailMessage.ts の `buildTestEmail`）と同じ内容を載せる
 */
export function TestEmail(links: TestEmailProps) {
  return (
    <EmailLayout preview={MESSAGE} {...links}>
      <Heading as="h1" style={styles.heading}>
        テストメール
      </Heading>
      <Text style={styles.body}>{MESSAGE}</Text>
    </EmailLayout>
  );
}

/** テストメールの HTML を作る */
export function renderTestEmail(props: TestEmailProps): string {
  return renderEmail(<TestEmail {...props} />);
}

const styles = {
  heading: {
    margin: 0,
    color: colors.ink,
    fontSize: fontSizes.lg,
    fontWeight: 700,
    lineHeight: lineHeights.heading,
  },
  body: {
    margin: "16px 0 0",
    color: colors.ink,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.body,
  },
} satisfies Record<string, CSSProperties>;
