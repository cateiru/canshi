import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SELF_CANONICAL_ALTERNATES } from "@/features/shared/selfCanonical";

/** ヘルプの一覧・すべての記事に、クエリを除いたそのページの URL を canonical として付ける */
export const metadata: Metadata = {
  alternates: SELF_CANONICAL_ALTERNATES,
};

export default function HelpLayout({ children }: { children: ReactNode }) {
  return children;
}
