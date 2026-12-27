"use client";

import type { ComponentProps } from "react";
import { Breadcrumb } from "@/components/ui";
import { withCallbackUrl } from "../domain/callbackUrl";
import { useViewer } from "./ViewerProvider";

type PublicPageBreadcrumbProps = {
  /** ログイン画面から開いたときに引き継いだ、ログイン後の遷移先（`sanitizeCallbackUrl` で確かめたもの） */
  callbackUrl: string;
  /** 設定より下の項目 */
  items: ComponentProps<typeof Breadcrumb>["items"];
};

/**
 * 設定の下にあって、ログインしていなくても開けるページ（規約・見た目設定）のパンくず。ログインしていなければ、
 * トップ・設定は開けないため、ログイン後の遷移先を引き継いでログイン画面へ戻れるようにする。
 * ログイン中かどうかがわかるまでは、ログインしていないものとして出す
 */
export function PublicPageBreadcrumb({
  callbackUrl,
  items,
}: PublicPageBreadcrumbProps) {
  const { viewer } = useViewer();
  const parents = viewer
    ? [
        { label: "トップ", href: "/cats" },
        { label: "設定", href: "/settings" },
      ]
    : [{ label: "ログイン", href: withCallbackUrl("/login", callbackUrl) }];
  return <Breadcrumb items={[...parents, ...items]} />;
}
