import type { ObjectRef } from "@pothos/core";
import type {
  RecordCursor,
  RecordPage,
  RecordPageRequest,
} from "@/db/recordPages";
import { RECORD_PAGE_SIZE } from "@/features/shared/pagination";
import { type GraphqlBuilder, graphqlObjectRef } from "./builder";
import { type GraphqlFieldErrors, invalidInputError } from "./errors";

/*
 * 一覧のページング。ページ番号ではなく、読んだページの端（カーソル）を渡して隣のページを読む。
 * 読んでいるあいだに記録が増減しても、同じ記録が 2 回出たり、抜けたりしない
 */

/** 一覧の 1 ページの件数の上限 */
export const MAX_PAGE_SIZE = 100;

type ConnectionArgs = {
  first?: number | null;
  after?: string | null;
  last?: number | null;
  before?: string | null;
};

/** ページに分けた一覧の引数。`toRecordPageRequest` で確かめてから使う */
export function connectionArgs(builder: GraphqlBuilder) {
  return builder.args((t) => ({
    first: t.int({
      description: `先頭（after があればその次）から読む件数（${MAX_PAGE_SIZE} まで）。first も last もなければ ${RECORD_PAGE_SIZE} 件`,
    }),
    after: t.string({
      description: "この位置の次から読む。前に読んだページの endCursor",
    }),
    last: t.int({
      description: `末尾（before があればその手前）から読む件数（${MAX_PAGE_SIZE} まで）。並び順は first と同じ`,
    }),
    before: t.string({
      description: "この位置の手前を読む。前に読んだページの startCursor",
    }),
  }));
}

/** 一覧の引数を確かめ、読む範囲にする。上限を超えた件数は、黙って減らさずに断る */
export function toRecordPageRequest({
  first,
  after,
  last,
  before,
}: ConnectionArgs): RecordPageRequest {
  const isPrevious = last != null || before != null;
  const fieldErrors: GraphqlFieldErrors = {};
  if (isPrevious && (first != null || after != null)) {
    fieldErrors[last != null ? "last" : "before"] = [
      "first・after と、last・before は、どちらか一方だけを指定してください",
    ];
  }
  for (const [name, size] of Object.entries({ first, last })) {
    if (size != null && (size < 1 || size > MAX_PAGE_SIZE)) {
      fieldErrors[name] = [`件数は 1 から ${MAX_PAGE_SIZE} で指定してください`];
    }
  }
  const token = isPrevious ? before : after;
  const cursor = token == null ? null : decodeCursor(token);
  if (token != null && !cursor) {
    fieldErrors[isPrevious ? "before" : "after"] = [
      "読んだページの startCursor・endCursor を指定してください",
    ];
  }
  if (Object.keys(fieldErrors).length > 0) {
    throw invalidInputError(fieldErrors);
  }
  return {
    direction: isPrevious ? "previous" : "next",
    cursor,
    size: (isPrevious ? last : first) ?? RECORD_PAGE_SIZE,
  };
}

/** ページに分けた一覧の、上限の数え方（`complexity`）。実際に読む件数を掛ける */
export function connectionComplexity({ first, last }: ConnectionArgs) {
  return {
    field: 1,
    multiplier: Math.max(first ?? last ?? RECORD_PAGE_SIZE, 1),
  };
}

/**
 * カーソルは、記録の日時（秒）と ID から作る。中身はいつでも変えられるよう、使う側には読めない値として渡す。
 * 権限の確認には使わない（猫を参照できるかは、カーソルに関係なく確かめる）
 */
function encodeCursor({ occurredAt, id }: RecordCursor): string {
  return btoa(`${occurredAt.getTime() / 1000}:${id}`)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function decodeCursor(token: string): RecordCursor | null {
  let text: string;
  try {
    text = atob(token.replaceAll("-", "+").replaceAll("_", "/"));
  } catch {
    return null;
  }
  const match = /^(-?\d{1,11}):([\w-]+)$/.exec(text);
  return match
    ? { occurredAt: new Date(Number(match[1]) * 1000), id: match[2] }
    : null;
}

type PageInfo = {
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  startCursor: string | null;
  endCursor: string | null;
};

const pageInfoRef = graphqlObjectRef<PageInfo>("PageInfo");

/** どの一覧でも使う `PageInfo` を定義する */
export function definePaginationGraphql(builder: GraphqlBuilder) {
  builder.objectType(pageInfoRef(builder), {
    description: "一覧の、読んだページの位置",
    fields: (t) => ({
      hasNextPage: t.exposeBoolean("hasNextPage", {
        description: "次のページがあるか",
      }),
      hasPreviousPage: t.exposeBoolean("hasPreviousPage", {
        description: "前のページがあるか",
      }),
      startCursor: t.exposeString("startCursor", {
        nullable: true,
        description:
          "先頭の位置。before に渡すと前のページを読む。0 件なら null",
      }),
      endCursor: t.exposeString("endCursor", {
        nullable: true,
        description:
          "末尾の位置。after に渡すと次のページを読む。0 件なら null",
      }),
    }),
  });
}

/** 一覧の 1 ページと、全体の件数の数え方。件数は、クエリで求められたときだけ数える */
export type RecordConnection<Item> = RecordPage<Item> & {
  countTotal: () => Promise<number>;
};

/**
 * ページに分けた一覧の型（`<名前>Connection`・`<名前>Edge`）を定義し、その目印を返す。
 * 項目は、GraphQL で広く使われている形（Relay の Connection）にそろえる。
 * `occurredAt` は、並べるのに使った日時を返す関数
 */
export function defineConnectionType<Item extends { id: string }>(
  builder: GraphqlBuilder,
  name: string,
  itemRef: ObjectRef<GraphqlBuilder["$inferSchemaTypes"], Item>,
  occurredAt: (item: Item) => Date,
) {
  const cursorOf = (item: Item) =>
    encodeCursor({ occurredAt: occurredAt(item), id: item.id });
  const edgeRef = graphqlObjectRef<Item>(`${name}Edge`)(builder);
  builder.objectType(edgeRef, {
    fields: (t) => ({
      cursor: t.string({
        description: "この項目の位置。after・before に渡せる",
        resolve: cursorOf,
      }),
      node: t.field({
        type: itemRef,
        // 中身の型が決まっていない（`Item`）ため、Pothos は `itemRef` と同じ型だと判断できない
        resolve: (item) => item as never,
      }),
    }),
  });

  const connectionRef = graphqlObjectRef<RecordConnection<Item>>(
    `${name}Connection`,
  )(builder);
  builder.objectType(connectionRef, {
    fields: (t) => ({
      totalCount: t.int({
        description: "すべてのページを合わせた件数",
        resolve: ({ countTotal }) => countTotal(),
      }),
      edges: t.field({
        type: [edgeRef],
        // 件数は、一覧の項目（`connectionComplexity`）で掛けてある
        complexity: { field: 1, multiplier: 1 },
        resolve: ({ items }) => items,
      }),
      pageInfo: t.field({
        type: pageInfoRef(builder),
        resolve: ({ items, hasNextPage, hasPreviousPage }) => {
          const [first, last] = [items.at(0), items.at(-1)];
          return {
            hasNextPage,
            hasPreviousPage,
            startCursor: first ? cursorOf(first) : null,
            endCursor: last ? cursorOf(last) : null,
          };
        },
      }),
    }),
  });
  return connectionRef;
}
