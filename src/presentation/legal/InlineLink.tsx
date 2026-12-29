import type { ReactNode } from "react";
import { Link } from "@/presentation/navigation/Link";
import styles from "./LegalDocumentView.module.css";

/** 規約・ポリシーの本文の中のリンク */
export function InlineLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  const className = styles.inlineLink;
  // メールアドレスや外部のサイトは、アプリ内の遷移（`Link`）にしない
  if (!href.startsWith("/")) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}
