import { MapperKind, mapSchema } from "@graphql-tools/utils";
import { API_MEDIA_UPLOAD_PATH } from "@/domain/api/endpoint";
import { toExternalSchema } from "@/features/graphql/presentation/externalSchema";
import { createGraphqlSchema } from "@/features/graphql/presentation/schema";

/**
 * 外部接続の API に公開するスキーマを作る。画面のスキーマのうち、定義に印を付けて公開すると決めたものだけを残す
 * （`toExternalSchema`）。
 *
 * トークンは、発行したユーザーとして動く。家・猫を参照できるかは画面と同じリゾルバーが確かめるため、印では
 * 「トークンから使えてよいものか」だけを決める。次の書き込みは公開しない。トークンが漏れたときに、取り返しの
 * つかないことをされないようにするため（docs/context/external-access.md の「API を GraphQL にする」）
 *
 * - 記録・猫・家・商品の削除
 * - 家のメンバー・オーナー・招待
 * - アカウント・ログイン・通知・お問い合わせ・ほかの接続やトークン
 */
export function createApiSchema() {
  return mapSchema(toExternalSchema(createGraphqlSchema()), {
    // 下書きのアップロード先が、画面と違う
    [MapperKind.INPUT_OBJECT_FIELD]: (field) => ({
      ...field,
      description: field.description?.replace(
        "/api/media/uploads",
        API_MEDIA_UPLOAD_PATH,
      ),
    }),
  });
}
