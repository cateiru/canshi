import type { RecordChangeLogRecordType } from "@/db/schema";
import { MCP_CLIENT_APPS } from "@/domain/mcp/clientApp";
import type {
  RecordChangeHistoryEntry,
  RecordContributions,
  RecordContributor,
} from "@/domain/record-contributors/contributor";
import {
  type GraphqlBuilder,
  graphqlDefinition,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import { graphqlEnumValues } from "@/features/graphql/presentation/enumValues";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import {
  listRecordContributors,
  recordContributorKey,
} from "@/infrastructure/record-contributors/queries";

/** 記録を作成・編集した人と、その履歴。どの記録の型にも `contributions` として足す */
export const recordContributionsRef = graphqlObjectRef<RecordContributions>(
  "RecordContributions",
);

const recordContributorRef =
  graphqlObjectRef<RecordContributor>("RecordContributor");

const recordChangeRef =
  graphqlObjectRef<RecordChangeHistoryEntry>("RecordChange");

const contributionsLoader = graphqlLoader<
  RecordContributions,
  RecordChangeLogRecordType
>(async (recordIds, recordType, { user, env }) => {
  const byKey = await listRecordContributors(
    recordIds.map((recordId) => ({ recordType, recordId })),
    user.id,
    env.DB,
  );
  return new Map(
    recordIds.flatMap((recordId) => {
      const value = byKey.get(recordContributorKey(recordType, recordId));
      return value ? [[recordId, value] as const] : [];
    }),
  );
});

/**
 * 記録の `contributions` を読む。履歴を残し始める前に作られ、その後に編集されていない記録では、空にする。
 * 記録は、ログイン中のユーザーが参照できることを確かめたものだけを渡すこと
 */
export async function loadRecordContributions(
  ctx: GraphqlContext,
  recordType: RecordChangeLogRecordType,
  recordId: string,
): Promise<RecordContributions> {
  return (
    (await contributionsLoader(ctx, recordType).load(recordId)) ?? {
      contributors: [],
      history: [],
    }
  );
}

/** 見分けられる AI のアプリ。AI との接続でも使う */
export const recordContributorAppEnum = graphqlDefinition((builder) =>
  builder.enumType("RecordContributorApp", {
    description: "アイコンを見分けられる AI のアプリ",
    values: graphqlEnumValues(MCP_CLIENT_APPS),
  }),
);

/** 1 件の記録を作成・編集する人・回数の目安（クエリの上限を数えるのに使う） */
const TYPICAL_CHANGES = 3;

export function defineRecordContributorGraphql(builder: GraphqlBuilder) {
  const RecordContributorKindEnum = builder.enumType("RecordContributorKind", {
    description: "USER=画面から、AI=AI との接続から、API=API から",
    values: graphqlEnumValues(["user", "ai", "api"]),
  });
  const RecordChangeActionEnum = builder.enumType("RecordChangeAction", {
    values: graphqlEnumValues(["create", "update"]),
  });

  builder.objectType(recordContributorRef(builder), {
    description:
      "記録を作成・編集した人。同じ人でも、画面・AI との接続・API は別に数える",
    fields: (t) => ({
      kind: t.expose("kind", { type: RecordContributorKindEnum }),
      userName: t.exposeString("userName", {
        description:
          "kind が AI・API のときは、接続を許可した人・トークンを発行した人",
      }),
      iconMediaAssetId: t.id({
        directives: { internal: {} },
        nullable: true,
        description: "アイコンの画像。kind が USER のときだけ入る",
        resolve: (contributor) =>
          contributor.kind === "user" ? contributor.iconMediaAssetId : null,
      }),
      clientName: t.string({
        nullable: true,
        description: "AI のアプリが名乗った名前。kind が AI のときだけ入る",
        resolve: (contributor) =>
          contributor.kind === "ai" ? contributor.clientName : null,
      }),
      app: t.field({
        type: recordContributorAppEnum(builder),
        nullable: true,
        description: "kind が AI で、わかるときだけ入る",
        resolve: (contributor) =>
          contributor.kind === "ai" ? contributor.app : null,
      }),
      tokenName: t.string({
        nullable: true,
        description:
          "API トークンの名前。kind が API のときだけ入り、削除されたトークンなら null",
        resolve: (contributor) =>
          contributor.kind === "api" ? contributor.tokenName : null,
      }),
    }),
  });

  builder.objectType(recordChangeRef(builder), {
    description: "1 回の保存",
    fields: (t) => ({
      action: t.expose("action", { type: RecordChangeActionEnum }),
      contributorIndex: t.exposeInt("contributorIndex", {
        description: "保存した人。contributors の何番目か（0 から）",
      }),
      changedAt: t.expose("changedAt", { type: "DateTime" }),
    }),
  });

  builder.objectType(recordContributionsRef(builder), {
    description: "記録を作成・編集した人と、その履歴",
    fields: (t) => ({
      contributors: t.field({
        type: [recordContributorRef(builder)],
        description: "最初に操作した順。作成した人が先頭",
        complexity: { field: 1, multiplier: TYPICAL_CHANGES },
        resolve: ({ contributors }) => contributors,
      }),
      history: t.field({
        type: [recordChangeRef(builder)],
        description: "古い順",
        complexity: { field: 1, multiplier: TYPICAL_CHANGES },
        resolve: ({ history }) => history,
      }),
    }),
  });
}
