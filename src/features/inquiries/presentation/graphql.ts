import {
  addInquiryMessage,
  closeInquiry,
  createInquiry,
} from "@/application/inquiries/mutations";
import { pageOfRecords } from "@/db/recordPages";
import { INQUIRY_CLOSED_STATUSES, INQUIRY_MESSAGE_SENDERS } from "@/db/schema";
import { inquiryDisplayStatus } from "@/domain/entity/inquiry";
import {
  AWAITING_INQUIRIES_LIMIT_MESSAGE,
  CLOSED_INQUIRY_MESSAGE,
  inquiryAlreadyClosedMessage,
} from "@/domain/inquiries/labels";
import {
  INQUIRY_MESSAGE_MAX_LENGTH,
  inquiryMessageFormSchema,
} from "@/domain/inquiries/schema";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import { graphqlEnumValues } from "@/features/graphql/presentation/enumValues";
import {
  AppGraphqlError,
  notFoundError,
  parseGraphqlInput,
  rateLimitedError,
} from "@/features/graphql/presentation/errors";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import {
  connectionArgs,
  connectionComplexity,
  defineConnectionType,
  toRecordPageRequest,
} from "@/features/graphql/presentation/pagination";
import { defineSavePayload } from "@/features/graphql/presentation/savePayload";
import { viewerRef } from "@/features/users/presentation/graphql";
import {
  getInquirySummaryForUser,
  INQUIRY_SUMMARY_LENGTH,
  type InquiryMessageItem,
  type InquirySummary,
  listInquiriesForUser,
  listInquiryMessages,
} from "@/infrastructure/inquiries/queries";
import { isRateLimited } from "@/infrastructure/rate-limits/rateLimiter";

/** ログイン中のユーザーのお問い合わせ。ほかのユーザーのものは返さない */
const inquiryRef = graphqlObjectRef<InquirySummary>("Inquiry");
const inquiryMessageRef =
  graphqlObjectRef<InquiryMessageItem>("InquiryMessage");

const messagesLoader = graphqlLoader<InquiryMessageItem[]>(
  (inquiryIds, _args, { env }) => listInquiryMessages(inquiryIds, env.DB),
);

/** 会話のメッセージの数の目安（クエリの上限を数えるのに使う） */
const TYPICAL_MESSAGES = 5;

async function requireInquiry(
  { user, env }: GraphqlContext,
  id: string,
): Promise<InquirySummary> {
  const inquiry = await getInquirySummaryForUser(id, user.id, env.DB);
  if (!inquiry) {
    throw notFoundError("お問い合わせ");
  }
  return inquiry;
}

/** 運営が読み切れないほど送られないよう、新しいお問い合わせと続きを合わせて、ユーザーごとに数える */
async function requireWithinSendLimit({ user, env }: GraphqlContext) {
  if (await isRateLimited("inquiry-send", { userId: user.id }, { env })) {
    throw rateLimitedError();
  }
}

export function defineInquiryGraphql(builder: GraphqlBuilder) {
  const InquiryStatusEnum = builder.enumType("InquiryStatus", {
    description:
      "お問い合わせの状態。AWAITING は CANSHI の返信待ち、REPLIED は返信あり、RESOLVED は解決済み、CLOSED はクローズ。RESOLVED・CLOSED には、続きを送れない",
    values: graphqlEnumValues(["awaiting", "replied", "resolved", "closed"]),
  });
  const InquiryClosedStatusEnum = builder.enumType("InquiryClosedStatus", {
    description:
      "お問い合わせを終えた状態。RESOLVED は解決済み、CLOSED はクローズ",
    values: graphqlEnumValues(INQUIRY_CLOSED_STATUSES),
  });
  const InquirySenderEnum = builder.enumType("InquirySender", {
    description:
      "USER はお問い合わせたユーザー（あなた）、ADMIN は運営（CANSHI）",
    values: graphqlEnumValues(INQUIRY_MESSAGE_SENDERS),
  });

  builder.objectType(inquiryMessageRef(builder), {
    description: "お問い合わせのメッセージ",
    fields: (t) => ({
      id: t.exposeID("id"),
      sender: t.expose("sender", { type: InquirySenderEnum }),
      body: t.exposeString("body", { description: "プレーンテキスト" }),
      sentAt: t.expose("createdAt", { type: "DateTime" }),
    }),
  });
  builder.objectType(inquiryRef(builder), {
    description: "CANSHI へのお問い合わせ",
    fields: (t) => ({
      id: t.exposeID("id"),
      summary: t.exposeString("summary", {
        description: `最初のメッセージの、先頭 ${INQUIRY_SUMMARY_LENGTH} 文字`,
      }),
      status: t.field({
        type: InquiryStatusEnum,
        resolve: (inquiry) => inquiryDisplayStatus(inquiry),
      }),
      messages: t.field({
        type: [inquiryMessageRef(builder)],
        description: "会話。送った順",
        complexity: { field: 1, multiplier: TYPICAL_MESSAGES },
        resolve: async ({ id }, _args, ctx) =>
          (await messagesLoader(ctx, null).load(id)) ?? [],
      }),
      lastMessageAt: t.expose("lastMessageAt", { type: "DateTime" }),
      closedAt: t.expose("closedAt", {
        type: "DateTime",
        nullable: true,
        description: "終えた日時。終えていなければ null",
      }),
      closedBy: t.expose("closedBy", {
        type: InquirySenderEnum,
        nullable: true,
        description: "終えた側。終えていなければ null",
      }),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
    }),
  });

  const connection = defineConnectionType(
    builder,
    "Inquiry",
    inquiryRef(builder),
    ({ lastMessageAt }) => lastMessageAt,
  );
  builder.objectField(viewerRef(builder), "inquiries", (t) =>
    t.field({
      type: connection,
      description: "お問い合わせ。最後のメッセージの新しい順",
      args: connectionArgs(builder),
      complexity: connectionComplexity,
      resolve: async (viewer, args, { env }) => {
        const request = toRecordPageRequest(args);
        // 送れる数に限りがあり、1 人分は多くないため、画面と同じくすべて読んでから分ける
        const inquiries = await listInquiriesForUser(viewer.id, env.DB);
        return {
          ...pageOfRecords(inquiries, request, ({ id, lastMessageAt }) => ({
            id,
            occurredAt: lastMessageAt,
          })),
          countTotal: async () => inquiries.length,
        };
      },
    }),
  );
  builder.queryField("inquiry", (t) =>
    t.field({
      type: inquiryRef(builder),
      description: "ログイン中のユーザーのお問い合わせ",
      args: { id: t.arg.id({ required: true }) },
      resolve: (_root, { id }, ctx) => requireInquiry(ctx, id),
    }),
  );

  const payload = defineSavePayload(builder, "Inquiry", inquiryRef(builder), {
    field: "inquiry",
  });
  const InquiryMessageInput = builder.inputType("InquiryMessageInput", {
    fields: (t) => ({
      body: t.string({
        required: true,
        description: `${INQUIRY_MESSAGE_MAX_LENGTH} 文字以内`,
      }),
    }),
  });

  builder.mutationField("createInquiry", (t) =>
    t.field({
      type: payload,
      description: "お問い合わせを送る",
      args: { input: t.arg({ type: InquiryMessageInput, required: true }) },
      resolve: async (_root, { input }, ctx) => {
        const { body } = parseGraphqlInput(inquiryMessageFormSchema, input);
        await requireWithinSendLimit(ctx);
        const result = await createInquiry(ctx.user.id, body, ctx.env.DB);
        if (result.status === "limit-reached") {
          throw new AppGraphqlError(
            "CONFLICT",
            AWAITING_INQUIRIES_LIMIT_MESSAGE,
          );
        }
        return { item: await requireInquiry(ctx, result.inquiryId) };
      },
    }),
  );

  builder.mutationField("sendInquiryMessage", (t) =>
    t.field({
      type: payload,
      description:
        "お問い合わせの続きを送る。返信の通知（INQUIRY_REPLIED）は完了になる",
      args: {
        id: t.arg.id({ required: true }),
        input: t.arg({ type: InquiryMessageInput, required: true }),
      },
      resolve: async (_root, { id, input }, ctx) => {
        const { body } = parseGraphqlInput(inquiryMessageFormSchema, input);
        await requireWithinSendLimit(ctx);
        switch (await addInquiryMessage(id, ctx.user.id, body, ctx.env.DB)) {
          case "not-found":
            throw notFoundError("お問い合わせ");
          case "closed":
            throw new AppGraphqlError("CONFLICT", CLOSED_INQUIRY_MESSAGE);
          default:
            return { item: await requireInquiry(ctx, id) };
        }
      },
    }),
  );

  builder.mutationField("closeInquiry", (t) =>
    t.field({
      type: payload,
      description:
        "お問い合わせを、解決済み・クローズにして終える。終えた後は戻せず、続きも送れない",
      args: {
        id: t.arg.id({ required: true }),
        status: t.arg({ type: InquiryClosedStatusEnum, required: true }),
      },
      resolve: async (_root, { id, status }, ctx) => {
        const result = await closeInquiry(id, ctx.user.id, status, ctx.env.DB);
        if (result.status === "not-found") {
          throw notFoundError("お問い合わせ");
        }
        if (result.status === "already-closed" && result.current !== status) {
          throw new AppGraphqlError(
            "CONFLICT",
            inquiryAlreadyClosedMessage(result.current),
          );
        }
        return { item: await requireInquiry(ctx, id) };
      },
    }),
  );
}
