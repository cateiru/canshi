"use client";

import { type ComponentProps, Suspense } from "react";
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
  className = styles.inlineLink,
  ...props
}: LegalDocumentLinkProps) {
  return (
    // フッターはすべてのページにあり、静的に作るページではクエリを読めない。読めるまでは
    // 遷移先を付けないリンクを出す（useSearchParams は Suspense の中で使う決まり）
    <Suspense fallback={<Link className={className} {...props} />}>
      <LinkWithCallbackUrl className={className} {...props} />
    </Suspense>
  );
}

function LinkWithCallbackUrl({ href, ...props }: LegalDocumentLinkProps) {
  // App Router の外（単体テストなど）では null になる
  const callbackUrl = useSearchParams()?.get("callbackUrl") ?? undefined;
  return (
    <Link
      href={withCallbackUrl(href, sanitizeCallbackUrl(callbackUrl))}
      {...props}
    />
  );
}
