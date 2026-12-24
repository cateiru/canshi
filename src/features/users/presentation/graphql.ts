import type { User } from "@/db/schema";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";

/** ログイン中のユーザー。ほかのユーザーには使わない（本人だけに見せる項目を足していくため） */
export const viewerRef = graphqlObjectRef<User>("Viewer");

export function defineUserGraphql(builder: GraphqlBuilder) {
  builder.objectType(viewerRef(builder), {
    description: "ログイン中のユーザー",
    fields: (t) => ({
      id: t.exposeID("id"),
      name: t.exposeString("name"),
    }),
  });

  builder.queryField("viewer", (t) =>
    t.field({
      type: viewerRef(builder),
      description: "ログイン中のユーザー",
      resolve: (_root, _args, { user }) => user,
    }),
  );
}
