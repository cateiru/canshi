import {
  requestTestEmail,
  setEmailNotificationEnabled,
} from "@/application/email-notifications/mutations";
import type { User } from "@/db/schema";
import { nextScheduledRunAt } from "@/domain/notifications/schedule";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import {
  AppGraphqlError,
  rateLimitedError,
} from "@/features/graphql/presentation/errors";
import { defineSavePayload } from "@/features/graphql/presentation/savePayload";
import { testNotificationPayload } from "@/features/notifications/presentation/testNotificationGraphql";
import { viewerRef } from "@/features/users/presentation/graphql";
import { getEmailConfig } from "@/infrastructure/email-notifications/emailSender";
import { isSubscribedToEmail } from "@/infrastructure/email-notifications/queries";
import { isRateLimited } from "@/infrastructure/rate-limits/rateLimiter";
import { EMAIL_NOT_SUBSCRIBED_MESSAGE } from "./messages";

const settingsRef = graphqlObjectRef<User>("EmailNotificationSettings");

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
      description: "お知らせをメールでも受け取る設定",
      resolve: (viewer) => viewer,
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
