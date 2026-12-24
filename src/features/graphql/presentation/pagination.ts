import type { ObjectRef } from "@pothos/core";
import type { RecordPage } from "@/db/recordPages";
import { RECORD_PAGE_SIZE } from "@/features/shared/pagination";
import { type GraphqlBuilder, graphqlObjectRef } from "./builder";
import { invalidInputError } from "./errors";

/** 一覧の 1 ページの件数の上限 */
export const MAX_PAGE_SIZE = 100;

type PageArgs = { page: number; pageSize: number };

/** ページに分けた一覧の引数。`toPageArgs` で確かめてから使う */
export function pageArgs(builder: GraphqlBuilder) {
  return builder.args((t) => ({
    page: t.int({
      required: true,
      defaultValue: 1,
      description: "ページ番号（1 から）。最後のページより後なら最後のページ",
    }),
    pageSize: t.int({
      required: true,
      defaultValue: RECORD_PAGE_SIZE,
      description: `1 ページの件数（${MAX_PAGE_SIZE} まで）`,
    }),
  }));
}

/** 一覧の引数が範囲に入っていることを確かめる。上限を超えた件数は、黙って減らさずに断る */
export function toPageArgs({ page, pageSize }: PageArgs): PageArgs {
  const fieldErrors: Record<string, string[]> = {};
  if (page < 1) {
    fieldErrors.page = ["ページ番号は 1 以上で指定してください"];
  }
  if (pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
    fieldErrors.pageSize = [
      `件数は 1 から ${MAX_PAGE_SIZE} で指定してください`,
    ];
  }
  if (Object.keys(fieldErrors).length > 0) {
    throw invalidInputError(fieldErrors);
  }
  return { page, pageSize };
}

/** ページに分けた一覧の、上限の数え方（`complexity`）。1 ページの件数を掛ける */
export function pageComplexity({ pageSize }: { pageSize: number }) {
  return { field: 1, multiplier: Math.max(pageSize, 1) };
}

/**
 * ページに分けた一覧の型（`<記録>Page`）を定義し、その目印を返す。
 * 項目は、画面の一覧（`paginate`）・API と同じ、ページ番号の方式にそろえる
 */
export function definePageType<Item>(
  builder: GraphqlBuilder,
  name: string,
  itemRef: ObjectRef<GraphqlBuilder["$inferSchemaTypes"], Item>,
) {
  const pageRef = graphqlObjectRef<RecordPage<Item>>(name)(builder);
  builder.objectType(pageRef, {
    fields: (t) => ({
      items: t.field({
        type: [itemRef],
        // 件数は、一覧の項目（`pageComplexity`）で掛けてある
        complexity: { field: 1, multiplier: 1 },
        resolve: ({ items }) => items,
      }),
      page: t.exposeInt("page", {
        description:
          "実際のページ番号。最後のページより後を指定したときは、最後のページ",
      }),
      totalPages: t.exposeInt("totalPages", {
        description: "総ページ数（0 件でも 1）",
      }),
      totalCount: t.exposeInt("totalCount", {
        description: "すべてのページを合わせた件数",
      }),
    }),
  });
  return pageRef;
}
