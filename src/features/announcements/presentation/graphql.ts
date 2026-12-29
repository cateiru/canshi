import type { Announcement } from "@/db/schema";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import { notFoundError } from "@/features/graphql/presentation/errors";
import { getAnnouncement } from "@/infrastructure/announcements/queries";

const announcementRef = graphqlObjectRef<Announcement>("Announcement");

export function defineAnnouncementGraphql(builder: GraphqlBuilder) {
  builder.objectType(announcementRef(builder), {
    description: "運営からのお知らせ。すべてのユーザーに送る",
    fields: (t) => ({
      id: t.exposeID("id"),
      title: t.exposeString("title"),
      body: t.exposeString("body", {
        description:
          "本文。プレーンテキストで、改行はそのまま表示し、URL はリンクにする",
      }),
      sentAt: t.expose("createdAt", {
        type: "DateTime",
        description: "送った日時",
      }),
    }),
  });

  builder.queryField("announcement", (t) =>
    t.field({
      type: announcementRef(builder),
      description:
        "運営からのお知らせ。ANNOUNCEMENT の通知の referenceId で読む。送った後に登録したユーザーも読める",
      args: { id: t.arg.id({ required: true }) },
      resolve: async (_root, { id }, { env }) => {
        const announcement = await getAnnouncement(id, env.DB);
        if (!announcement) {
          throw notFoundError("お知らせ");
        }
        return announcement;
      },
    }),
  );
}
