import {
  graphqlDefinition,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";

type TestNotification = { scheduledAt: Date };

/** テスト通知・テストメールを予約した結果。プッシュ通知とメールの両方で使う */
export const testNotificationPayload = graphqlDefinition((builder) => {
  const ref = graphqlObjectRef<TestNotification>(
    "RequestTestNotificationPayload",
  )(builder);
  builder.objectType(ref, {
    fields: (t) => ({
      scheduledAt: t.expose("scheduledAt", {
        type: "DateTime",
        description:
          "この時刻ごろに届く。お知らせと同じ、15 分ごとの送信で送るため、すぐには届かない",
      }),
    }),
  });
  return ref;
});
