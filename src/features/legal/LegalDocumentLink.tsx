"use client";

import type { ComponentProps } from "react";
import {
  sanitizeCallbackUrl,
  withCallbackUrl,
} from "@/features/auth/domain/callbackUrl";
import { Link } from "@/features/navigation/Link";
import { useSearchParams } from "@/features/navigation/router";
import styles from "./LegalDocumentView.module.css";

type LegalDocumentLinkProps = Omit<ComponentProps<typeof Link>, "href"> & {
  /** 利用規約・プライバシーポリシーのページの URL（`TERMS_PATH`・`PRIVACY_PATH`） */
  href: string;
};

/**
 * 利用規約・プライバシーポリシーへのリンク（本文の中のもう一方の文書へのリンクと、フッターのリンク）。
 * ログイン画面から開いたときのログイン後の遷移先（`callbackUrl`）を引き継ぎ、移った先のパンくずから
 * ログイン画面へ戻っても遷移先を失わないようにする。`className` を省略すると本文の中のリンクの見た目にする
 */
export function LegalDocumentLink({
  href,
  className = styles.inlineLink,
  ...props
}: LegalDocumentLinkProps) {
  const callbackUrl = useSearchParams().get("callbackUrl") ?? undefined;
  return (
    <Link
      href={withCallbackUrl(href, sanitizeCallbackUrl(callbackUrl))}
      className={className}
      {...props}
    />
  );
}
