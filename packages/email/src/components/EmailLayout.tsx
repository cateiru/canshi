import type { CSSProperties, ReactNode } from "react";
import {
  Body,
  Container,
  Head,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from "react-email";
import { colors, fontFamily, fontSizes, lineHeights, radii } from "../theme";

/** どのメールにも載せるリンク */
export type EmailLinks = {
  /** アプリのオリジン（`https://canshi.app` など）。ロゴの画像とリンクに使う */
  appUrl: string;
  /** ログインせずに配信を止めるページの URL */
  unsubscribeUrl: string;
};

type EmailLayoutProps = EmailLinks & {
  /** 受信したメールの一覧で、件名のあとに出る短い文 */
  preview: string;
  children: ReactNode;
};

/**
 * ロゴの画像のパス。アプリの public/icons/icon-192.png を、`appUrl` から読み込む。Gmail などは SVG を
 * 表示しないため PNG を使う。どのユーザーにも同じ URL のため、開いたかどうかを知る手がかりにはならない
 */
const LOGO_PATH = "/icons/icon-192.png";
const LOGO_SIZE = 40;

/**
 * お知らせのメールの枠。ロゴ・本文のカード・配信停止の案内を並べる。
 * 配信停止の案内は、テキストの本文（src/features/email-notifications/domain/emailMessage.ts の `withFooter`）と
 * 同じことを書く。変えるときは両方をそろえる
 */
export function EmailLayout({
  preview,
  appUrl,
  unsubscribeUrl,
  children,
}: EmailLayoutProps) {
  return (
    <Html lang="ja">
      <Head>
        {/* メールアプリのダークモードで色を勝手に反転させない（対応しているアプリだけ） */}
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
      </Head>
      {/* 一覧では 1 行で出るため、本文の改行は空白にする */}
      <Preview>{preview.replace(/\s+/g, " ").trim()}</Preview>
      <Body lang="ja" style={styles.body}>
        <Container style={styles.container}>
          <Section style={styles.header}>
            <Link href={appUrl} style={styles.brand}>
              <Img
                src={new URL(LOGO_PATH, appUrl).toString()}
                width={LOGO_SIZE}
                height={LOGO_SIZE}
                alt=""
                style={styles.logo}
              />
              <span style={styles.brandName}>CANSHI</span>
            </Link>
          </Section>
          <Section style={styles.card}>{children}</Section>
          <Section style={styles.footer}>
            <Text style={styles.footerText}>
              このメールは、CANSHI
              の通知設定で「メールでも受け取る」をオンにしている方にお送りしています。
            </Text>
            <Text style={styles.footerText}>
              受け取りをやめるときは、
              <Link href={unsubscribeUrl} style={styles.footerLink}>
                配信停止のページ
              </Link>
              で止めてください。ログインはいりません。
            </Text>
            <Text style={styles.footerText}>
              このメールには返信できません。
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

const styles = {
  body: {
    margin: 0,
    padding: "24px 0",
    backgroundColor: colors.pageBackground,
    color: colors.ink,
    fontFamily,
  },
  container: {
    maxWidth: "560px",
    padding: "0 16px",
  },
  header: {
    padding: "0 4px 16px",
  },
  brand: {
    color: colors.ink,
    textDecoration: "none",
  },
  logo: {
    display: "inline-block",
    verticalAlign: "middle",
    borderRadius: "10px",
  },
  brandName: {
    display: "inline-block",
    verticalAlign: "middle",
    marginLeft: "10px",
    fontSize: fontSizes.lg,
    fontWeight: 700,
    letterSpacing: "0.04em",
    lineHeight: lineHeights.heading,
  },
  card: {
    padding: "32px 28px",
    backgroundColor: colors.surface,
    border: `1px solid ${colors.cardBorder}`,
    borderRadius: radii.lg,
  },
  footer: {
    padding: "24px 4px 0",
  },
  footerText: {
    margin: "0 0 8px",
    color: colors.inkMuted,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.body,
  },
  footerLink: {
    color: colors.link,
    textDecoration: "underline",
  },
} satisfies Record<string, CSSProperties>;
