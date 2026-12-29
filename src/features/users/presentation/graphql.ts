import type { User } from "@/db/schema";
import { getUserById } from "@/features/auth/infrastructure/users";
import { toProfileImageChange } from "@/features/cats/domain/profileImageForm";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import { parseGraphqlInput } from "@/features/graphql/presentation/errors";
import { defineSavePayload } from "@/features/graphql/presentation/savePayload";
import {
  loadMediaAsset,
  mediaAssetRef,
} from "@/features/media/presentation/graphql";
import { renameUser } from "../application/profile";
import { userProfileFormSchema } from "../domain/schema";
import { applyUserIconChange } from "../infrastructure/applyUserIcon";

/** ログイン中のユーザー。ほかのユーザーには使わない（本人だけに見せる項目を足していくため） */
export const viewerRef = graphqlObjectRef<User>("Viewer");

export function defineUserGraphql(builder: GraphqlBuilder) {
  builder.objectType(viewerRef(builder), {
    description: "ログイン中のユーザー",
    // 機能ごとに本人だけの項目を足していくため、外部接続の API には、選んだ項目だけを公開する
    directives: { internal: {} },
    fields: (t) => ({
      id: t.exposeID("id", { directives: { api: {} } }),
      name: t.exposeString("name", { directives: { api: {} } }),
      iconImage: t.field({
        type: mediaAssetRef(builder),
        nullable: true,
        description: "アイコンの画像（正方形）",
        resolve: ({ iconMediaAssetId }, _args, ctx) =>
          loadMediaAsset(ctx, iconMediaAssetId),
      }),
    }),
  });

  builder.queryField("viewer", (t) =>
    t.field({
      type: viewerRef(builder),
      directives: { api: {} },
      description: "ログイン中のユーザー",
      resolve: (_root, _args, { user }) => user,
    }),
  );

  const UpdateViewerInput = builder.inputType("UpdateViewerInput", {
    description: "省略した項目は変えない",
    fields: (t) => ({
      name: t.string(),
      iconImageId: t.id({
        description:
          "アイコンの画像。先に /api/media/uploads へ送った下書きの ID。null を指定すると外す",
      }),
    }),
  });
  builder.mutationField("updateViewer", (t) =>
    t.field({
      type: defineSavePayload(builder, "Viewer", viewerRef(builder), {
        field: "viewer",
        hasMedia: true,
      }),
      description: "ログイン中のユーザーの名前・アイコンを変える",
      args: { input: t.arg({ type: UpdateViewerInput, required: true }) },
      resolve: async (_root, { input }, { user, env }) => {
        const { iconImageId, ...values } = input;
        if (values.name !== undefined) {
          const { name } = parseGraphqlInput(userProfileFormSchema, values);
          await renameUser(user.id, name, env.DB);
        }
        const mediaError = await applyUserIconChange(
          user.id,
          toProfileImageChange(iconImageId),
          env,
        );
        return {
          item: (await getUserById(user.id, env.DB)) ?? user,
          mediaError,
        };
      },
    }),
  );
}
