import type { RecordChangeLogRecordType } from "@/db/schema";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import { MCP_CLIENT_APPS } from "@/features/mcp/domain/clientApp";
import type {
  RecordChangeHistoryEntry,
  RecordContributions,
  RecordContributor,
} from "../domain/contributor";
import {
  listRecordContributors,
  recordContributorKey,
} from "../infrastructure/queries";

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

/** 1 件の記録を作成・編集する人・回数の目安（クエリの上限を数えるのに使う） */
const TYPICAL_CHANGES = 3;

export function defineRecordContributorGraphql(builder: GraphqlBuilder) {
  const RecordContributorKindEnum = builder.enumType("RecordContributorKind", {
    description: "user=画面から、ai=AI との接続から、api=API から",
    values: ["user", "ai", "api"] as const,
  });
  const RecordContributorAppEnum = builder.enumType("RecordContributorApp", {
    description: "アイコンを見分けられる AI のアプリ",
    values: MCP_CLIENT_APPS,
  });
  const RecordChangeActionEnum = builder.enumType("RecordChangeAction", {
    values: ["create", "update"] as const,
  });

  builder.objectType(recordContributorRef(builder), {
    description:
      "記録を作成・編集した人。同じ人でも、画面・AI との接続・API は別に数える",
    fields: (t) => ({
      kind: t.expose("kind", { type: RecordContributorKindEnum }),
      userName: t.exposeString("userName", {
        description: "ai・api では、接続を許可した人・トークンを発行した人",
      }),
      iconMediaAssetId: t.id({
        nullable: true,
        description: "アイコンの画像。kind が user のときだけ入る",
        resolve: (contributor) =>
          contributor.kind === "user" ? contributor.iconMediaAssetId : null,
      }),
      clientName: t.string({
        nullable: true,
        description: "AI のアプリが名乗った名前。kind が ai のときだけ入る",
        resolve: (contributor) =>
          contributor.kind === "ai" ? contributor.clientName : null,
      }),
      app: t.field({
        type: RecordContributorAppEnum,
        nullable: true,
        description: "kind が ai で、わかるときだけ入る",
        resolve: (contributor) =>
          contributor.kind === "ai" ? contributor.app : null,
      }),
      tokenName: t.string({
        nullable: true,
        description:
          "API トークンの名前。kind が api のときだけ入り、削除されたトークンなら null",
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
