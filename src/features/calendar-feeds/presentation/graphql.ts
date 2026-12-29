import {
  deleteCalendarFeed,
  issueCalendarFeed,
} from "@/application/calendar-feeds/mutations";
import { calendarFeedUrl } from "@/domain/calendar-feeds/calendarFeed";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import { rateLimitedError } from "@/features/graphql/presentation/errors";
import { viewerRef } from "@/features/users/presentation/graphql";
import { getCalendarFeedForUser } from "@/infrastructure/calendar-feeds/queries";
import { isRateLimited } from "@/infrastructure/rate-limits/rateLimiter";

type CalendarFeed = NonNullable<
  Awaited<ReturnType<typeof getCalendarFeedForUser>>
>;

/** ログイン中のユーザーのカレンダーの購読 URL。URL（トークン）は保存していないため、項目に持たない */
const calendarFeedRef = graphqlObjectRef<CalendarFeed>("CalendarFeed");

const issuePayloadRef = graphqlObjectRef<{
  calendarFeed: CalendarFeed;
  url: string;
}>("IssueCalendarFeedPayload");

export function defineCalendarFeedGraphql(builder: GraphqlBuilder) {
  builder.objectType(calendarFeedRef(builder), {
    description:
      "カレンダーアプリが購読する URL。所属するすべての家のねこの予定を載せる",
    fields: (t) => ({
      id: t.exposeID("id"),
      issuedAt: t.expose("updatedAt", {
        type: "DateTime",
        description: "発行した日時。作り直したときは、その日時",
      }),
      lastAccessedAt: t.expose("lastAccessedAt", {
        type: "DateTime",
        nullable: true,
        description:
          "カレンダーアプリが最後に読んだ日時。まだ読まれていなければ null",
      }),
    }),
  });

  builder.objectField(viewerRef(builder), "calendarFeed", (t) =>
    t.field({
      type: calendarFeedRef(builder),
      nullable: true,
      description:
        "カレンダーの購読 URL。発行していなければ null。URL そのものは、発行したときにだけ返す",
      resolve: ({ id }, _args, { env }) => getCalendarFeedForUser(id, env.DB),
    }),
  );

  builder.objectType(issuePayloadRef(builder), {
    fields: (t) => ({
      calendarFeed: t.expose("calendarFeed", {
        type: calendarFeedRef(builder),
      }),
      url: t.exposeString("url", {
        description:
          "カレンダーアプリに登録する URL。知っている人は誰でも予定を見られる。返すのはこのときだけで、後から読むことはできない",
      }),
    }),
  });

  builder.mutationField("issueCalendarFeed", (t) =>
    t.field({
      type: issuePayloadRef(builder),
      description:
        "カレンダーの購読 URL を発行する。すでに発行していれば作り直し、前の URL は使えなくなる",
      resolve: async (_root, _args, { user, env, origin }) => {
        // 短い時間に大量に作り直されないよう、画面と合わせてユーザーごとに数える
        if (
          await isRateLimited(
            "calendar-feed-issue",
            { userId: user.id },
            { env },
          )
        ) {
          throw rateLimitedError();
        }
        const { token } = await issueCalendarFeed(user.id, env.DB);
        const calendarFeed = await getCalendarFeedForUser(user.id, env.DB);
        if (!calendarFeed) {
          throw new Error("発行したカレンダーの購読 URL を読めませんでした");
        }
        return { calendarFeed, url: calendarFeedUrl(origin, token) };
      },
    }),
  );

  builder.mutationField("deleteCalendarFeed", (t) =>
    t.boolean({
      description:
        "カレンダーの購読 URL を停止する。停止したら true、発行していなければ false",
      resolve: (_root, _args, { user, env }) =>
        deleteCalendarFeed(user.id, env.DB),
    }),
  );
}
