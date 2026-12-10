"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import {
  sanitizeCallbackUrl,
  withCallbackUrl,
} from "@/features/auth/domain/callbackUrl";
import styles from "./LegalDocumentView.module.css";

/**
 * 利用規約・プライバシーポリシーの本文の中の、もう一方の文書へのリンク。
 * ログイン画面から開いたときのログイン後の遷移先（`callbackUrl`）を引き継ぎ、移った先のパンくずから
 * ログイン画面へ戻っても遷移先を失わないようにする
 */
export function LegalDocumentLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  // App Router の外（単体テストなど）では null になる
  const callbackUrl = useSearchParams()?.get("callbackUrl") ?? undefined;
  return (
    <Link
      href={withCallbackUrl(href, sanitizeCallbackUrl(callbackUrl))}
      className={styles.inlineLink}
    >
      {children}
    </Link>
  );
}
