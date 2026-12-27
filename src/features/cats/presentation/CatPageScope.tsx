"use client";

import type { ReactNode } from "react";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { CatCoatIconScope } from "./CatCoatIconScope";
import { CatPageScopeDocument } from "./cats.generated";

/**
 * 猫のページ（`/cats/[catId]` 配下）の共通の枠。イラストアイコンの猫を、この猫の毛色で塗る。
 * 毛色を変えると、書き込みの応答から塗り直す。
 *
 * 参照できない猫かどうかは、中のページがそれぞれ猫を読んで確かめる（見つからなければ 404）。ここでも 404 にすると、
 * 猫を削除した後、一覧へ移る前に 404 のページが見えてしまう。また、中のページが読み始めるのを遅らせないよう、
 * 毛色を読み終わるのを待たずに中を出す
 */
export function CatPageScope({
  catId,
  children,
}: {
  catId: string;
  children: ReactNode;
}) {
  const query = useGraphqlQuery(
    CatPageScopeDocument,
    { id: catId },
    { ignoresNotFound: true },
  );
  const coatColor =
    query.status === "success" ? query.data.cat?.coatColor : undefined;

  return (
    <CatCoatIconScope
      catId={catId}
      coatColor={coatColor ? fromGraphqlEnum(coatColor) : null}
    >
      {children}
    </CatCoatIconScope>
  );
}
