import type { User } from "@/db/schema";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import {
  AppGraphqlError,
  rateLimitedError,
} from "@/features/graphql/presentation/errors";
import { defineSavePayload } from "@/features/graphql/presentation/savePayload";
import { nextScheduledRunAt } from "@/features/notifications/domain/schedule";
import { testNotificationPayload } from "@/features/notifications/presentation/testNotificationGraphql";
import { isRateLimited } from "@/features/rate-limits/infrastructure/rateLimiter";
import { viewerRef } from "@/features/users/presentation/graphql";
import {
  requestTestEmail,
  setEmailNotificationEnabled,
} from "../application/mutations";
import { canUseEmailNotifications } from "../domain/availability";
import { getEmailConfig } from "../infrastructure/emailSender";
import { isSubscribedToEmail } from "../infrastructure/queries";
import {
  EMAIL_NOT_SUBSCRIBED_MESSAGE,
  EMAIL_NOTIFICATION_UNAVAILABLE_MESSAGE,
} from "./messages";

const settingsRef = graphqlObjectRef<User>("EmailNotificationSettings");

/** メールでの通知を使えるユーザーであることを確かめる */
function requireAvailable({ role }: User) {
  if (!canUseEmailNotifications(role)) {
    throw new AppGraphqlError(
      "FORBIDDEN",
      EMAIL_NOTIFICATION_UNAVAILABLE_MESSAGE,
    );
  }
}

export function defineEmailNotificationGraphql(builder: GraphqlBuilder) {
  builder.objectType(settingsRef(builder), {
    description: "お知らせをメールでも受け取る設定",
    fields: (t) => ({
      isEnabled: t.boolean({
        description: "メールでも受け取っているか",
        resolve: ({ id }, _args, { env }) => isSubscribedToEmail(id, env.DB),
      }),
      isSendable: t.boolean({
        description:
          "このサーバーから、メールを送れるか。false なら、オンにしても届かない（プレビューの環境など）",
        resolve: (_user, _args, { env }) => getEmailConfig(env) !== null,
      }),
    }),
  });

  builder.objectField(viewerRef(builder), "emailNotificationSettings", (t) =>
    t.field({
      type: settingsRef(builder),
      nullable: true,
      description:
        "お知らせをメールでも受け取る設定。メールでの通知をまだ使えないユーザーでは null",
      resolve: (viewer) =>
        canUseEmailNotifications(viewer.role) ? viewer : null,
    }),
  );

  builder.mutationField("setEmailNotificationEnabled", (t) =>
    t.field({
      type: defineSavePayload(
        builder,
        "EmailNotificationSettings",
        viewerRef(builder),
        { field: "viewer" },
      ),
      description: "お知らせをメールでも受け取るかを変える",
      args: { isEnabled: t.arg.boolean({ required: true }) },
      resolve: async (_root, { isEnabled }, { user, env }) => {
        requireAvailable(user);
        await setEmailNotificationEnabled(user.id, isEnabled, env.DB);
        return { item: user };
      },
    }),
  );

  builder.mutationField("requestTestEmail", (t) =>
    t.field({
      type: testNotificationPayload(builder),
      description:
        "ログインに使っているメールアドレスへのテストメールを予約する",
      resolve: async (_root, _args, { user, env }) => {
        requireAvailable(user);
        if (await isRateLimited("test-email", { userId: user.id }, { env })) {
          throw rateLimitedError();
        }
        const now = new Date();
        const { outcome } = await requestTestEmail(user.id, now, env.DB);
        if (outcome === "not-subscribed") {
          throw new AppGraphqlError("CONFLICT", EMAIL_NOT_SUBSCRIBED_MESSAGE);
        }
        return { scheduledAt: nextScheduledRunAt(now) };
      },
    }),
  );
}
