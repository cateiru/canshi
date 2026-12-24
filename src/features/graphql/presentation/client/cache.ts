import type {
  Cache,
  CacheExchangeOpts,
  FieldInfo,
  UpdateResolver,
} from "@urql/exchange-graphcache";

/*
 * GraphQL で読んだデータのキャッシュ（Graphcache）の設定。データは型と `id` ごとに 1 つにまとまり、
 * 書き込みの応答で返した項目は、同じデータを表示しているほかの画面にも反映される。
 *
 * 記録の追加・削除・並び順は応答からはわからないため、どの一覧を読み直すかを `updates` に書く。
 * 書き忘れは `cache.test.ts` で見つかる
 */

/** `id` を持たない型。まとめる先がないため、読んだ場所（親の項目）ごとに持つ */
const embedded = () => null;

/** 型の上から直接読む一覧（`cats` など）を読み直させる */
function refreshQuery(fieldName: string): UpdateResolver {
  return (_result, _args, cache) => {
    for (const field of cache.inspectFields("Query")) {
      if (field.fieldName === fieldName) {
        cache.invalidate("Query", fieldName, field.arguments ?? undefined);
      }
    }
  };
}

/** 猫の一覧のうち、読んだことのあるもの（引数の違うページごとに 1 つ） */
function readCatFields(
  cache: Cache,
  catId: string,
  fieldName: string,
): FieldInfo[] {
  return cache
    .inspectFields({ __typename: "Cat", id: catId })
    .filter((field) => field.fieldName === fieldName);
}

/**
 * 追加・編集の後に、猫の一覧（`fieldName`）をどのページも読み直させる。編集でも、日時を変えると並び順が変わる。
 * どの猫かは、書き込みの引数の `catId` で決まる
 */
function refreshCatList(
  fieldName: string,
): UpdateResolver<unknown, { catId: string }> {
  return (_result, { catId }, cache) => {
    for (const field of readCatFields(cache, catId, fieldName)) {
      cache.invalidate(
        { __typename: "Cat", id: catId },
        field.fieldName,
        field.arguments ?? undefined,
      );
    }
  };
}

/**
 * 削除した記録を、猫の一覧（`fieldName`）のどのページからも外す。表示中の一覧からもすぐに消える。
 * 件数や次のページの有無は、`useGraphqlDelete` が読み直して合わせる
 */
function removeFromCatList(
  fieldName: string,
  typename: string,
): UpdateResolver<unknown, { catId: string; id: string }> {
  return (_result, { catId, id }, cache) => {
    const deletedKey = cache.keyOfEntity({ __typename: typename, id });
    for (const field of readCatFields(cache, catId, fieldName)) {
      const connection = cache.resolve(
        { __typename: "Cat", id: catId },
        field.fieldKey,
      ) as string | null;
      const edges = cache.resolve(connection, "edges") as string[] | null;
      if (connection && edges) {
        cache.link(
          connection,
          "edges",
          edges.filter((edge) => cache.resolve(edge, "node") !== deletedKey),
        );
      }
    }
  };
}

/** 削除したもの（`typename`）を消す。それを読んでいた画面は、どこから参照していても読み直す */
function removeEntity(
  typename: string,
): UpdateResolver<unknown, { id: string }> {
  return (_result, { id }, cache) => {
    cache.invalidate({ __typename: typename, id });
  };
}

export const cacheOptions = {
  // 一覧の Connection・Edge・PageInfo は、書かなくても `id` のない型として扱われる
  keys: {
    MediaSaveError: embedded,
    RecordChange: embedded,
    RecordContributions: embedded,
    RecordContributor: embedded,
    SaveCatPayload: embedded,
  },
  updates: {
    // 書き込みを足したら、応答だけでは直らない一覧をここに書く。なければ `() => {}` にする
    Mutation: {
      createCat: refreshQuery("cats"),
      updateCat: () => {},
      markCatNeutered: () => {},
      memorializeCat: () => {},
      restoreCatFromMemorial: () => {},
      deleteCat: removeEntity("Cat"),

      deleteMediaAsset: removeEntity("MediaAsset"),
      discardPendingMedia: () => {},

      createWaterRecord: refreshCatList("waterRecords"),
      updateWaterRecord: refreshCatList("waterRecords"),
      deleteWaterRecord: removeFromCatList("waterRecords", "WaterRecord"),
    },
  },
} satisfies Partial<CacheExchangeOpts>;
