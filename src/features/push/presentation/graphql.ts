import type { GraphqlBuilder } from "@/features/graphql/presentation/builder";
import {
  AppGraphqlError,
  invalidInputError,
  rateLimitedError,
} from "@/features/graphql/presentation/errors";
import { defineSavePayload } from "@/features/graphql/presentation/savePayload";
import { nextScheduledRunAt } from "@/features/notifications/domain/schedule";
import { testNotificationPayload } from "@/features/notifications/presentation/testNotificationGraphql";
import { isRateLimited } from "@/features/rate-limits/infrastructure/rateLimiter";
import { viewerRef } from "@/features/users/presentation/graphql";
import {
  requestTestPushForUser,
  subscribeToPush,
  unsubscribeFromPush,
} from "../application/mutations";
import { pushSubscribeSchema } from "../domain/subscriptionSchema";
import {
  INVALID_PUSH_SUBSCRIPTION_MESSAGE,
  PUSH_NOT_SUBSCRIBED_MESSAGE,
} from "./messages";

const ENDPOINT_DESCRIPTION = "ブラウザの PushSubscription の endpoint";

/** ブラウザのプッシュ通知（Web Push）。スマホアプリへのプッシュは扱わない */
export function definePushGraphql(builder: GraphqlBuilder) {
  const SubscribeToPushInput = builder.inputType("SubscribeToPushInput", {
    description: "ブラウザの PushManager.subscribe() の結果",
    fields: (t) => ({
      endpoint: t.string({ required: true, description: ENDPOINT_DESCRIPTION }),
      p256dh: t.string({ required: true }),
      auth: t.string({ required: true }),
      userAgent: t.string({ description: "500 文字以内" }),
    }),
  });

  builder.mutationField("subscribeToPush", (t) =>
    t.field({
      type: defineSavePayload(builder, "PushSubscription", viewerRef(builder), {
        field: "viewer",
      }),
      description:
        "このブラウザで、お知らせをプッシュ通知でも受け取る。同じブラウザで別のユーザーが登録していたときは、置き換える",
      args: { input: t.arg({ type: SubscribeToPushInput, required: true }) },
      resolve: async (_root, { input }, { user, env }) => {
        const parsed = pushSubscribeSchema.safeParse({
          ...input,
          userAgent: input.userAgent ?? undefined,
        });
        if (!parsed.success) {
          throw invalidInputError(
            Object.fromEntries(
              parsed.error.issues.map(({ path }) => [
                String(path[0]),
                [INVALID_PUSH_SUBSCRIPTION_MESSAGE],
              ]),
            ),
            INVALID_PUSH_SUBSCRIPTION_MESSAGE,
          );
        }
        if (
          await isRateLimited("push-subscribe", { userId: user.id }, { env })
        ) {
          throw rateLimitedError();
        }
        await subscribeToPush(user.id, parsed.data, env.DB);
        return { item: user };
      },
    }),
  );

  builder.mutationField("unsubscribeFromPush", (t) =>
    t.string({
      description:
        "このブラウザでプッシュ通知を受け取るのをやめ、その endpoint を返す。登録がなくてもエラーにしない",
      args: {
        endpoint: t.arg.string({
          required: true,
          description: ENDPOINT_DESCRIPTION,
        }),
      },
      resolve: async (_root, { endpoint }, { user, env }) => {
        await unsubscribeFromPush(user.id, endpoint, env.DB);
        return endpoint;
      },
    }),
  );

  builder.mutationField("requestTestPush", (t) =>
    t.field({
      type: testNotificationPayload(builder),
      description: "このブラウザへのテスト通知を予約する",
      args: {
        endpoint: t.arg.string({
          required: true,
          description: ENDPOINT_DESCRIPTION,
        }),
      },
      resolve: async (_root, { endpoint }, { user, env }) => {
        if (await isRateLimited("test-push", { userId: user.id }, { env })) {
          throw rateLimitedError();
        }
        const { outcome } = await requestTestPushForUser(
          user.id,
          endpoint,
          env.DB,
        );
        if (outcome === "not-subscribed") {
          throw new AppGraphqlError("CONFLICT", PUSH_NOT_SUBSCRIBED_MESSAGE);
        }
        return { scheduledAt: nextScheduledRunAt(new Date()) };
      },
    }),
  );
}
