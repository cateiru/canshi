import type { ObjectRef } from "@pothos/core";
import type { MediaSaveError } from "@/features/media/domain/saveError";
import { mediaSaveErrorRef } from "@/features/media/presentation/graphql";
import { type GraphqlBuilder, graphqlObjectRef } from "./builder";

/** 作成・編集の結果。`mediaError` は、写真を持つ型だけが使う */
export type SaveResult<Item> = {
  item: Item;
  mediaError?: MediaSaveError | null;
};

type SavePayloadOptions = {
  /** 保存したものを入れる項目の名前。記録は、画面の共通の処理で扱えるよう、どれも `record` にする */
  field?: string;
  /** 写真を持つ型か。本体は保存できて添付だけ失敗したときの理由（`mediaError`）を足す */
  hasMedia?: boolean;
};

/**
 * 作成・編集の結果の型（`Save<名前>Payload`）を定義し、その目印を返す。リゾルバーは `SaveResult` を返す。
 * 保存したものを直接返さず型で包むのは、公開した後に、互換性を保ったまま項目を足せるようにするため
 */
export function defineSavePayload<Item>(
  builder: GraphqlBuilder,
  name: string,
  itemRef: ObjectRef<GraphqlBuilder["$inferSchemaTypes"], Item>,
  { field = "record", hasMedia = false }: SavePayloadOptions = {},
) {
  const payloadRef = graphqlObjectRef<SaveResult<Item>>(`Save${name}Payload`)(
    builder,
  );
  builder.objectType(payloadRef, {
    fields: (t) => ({
      [field]: t.field({
        type: itemRef,
        // 中身の型が決まっていない（`Item`）ため、Pothos は `itemRef` と同じ型だと判断できない
        resolve: ({ item }) => item as never,
      }),
      ...(hasMedia && {
        mediaError: t.field({
          type: mediaSaveErrorRef(builder),
          nullable: true,
          description:
            "本体は保存できて、添付だけを保存できなかったときの理由。すべて保存できたら null",
          resolve: ({ mediaError }) => mediaError,
        }),
      }),
    }),
  });
  return payloadRef;
}
