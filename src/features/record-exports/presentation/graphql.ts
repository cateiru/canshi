import {
  deleteRecordExport,
  requestRecordExport,
} from "@/application/record-exports/mutations";
import { RECORD_EXPORT_FAILURE_REASONS } from "@/db/schema";
import {
  normalizeRecordExportTypes,
  RECORD_EXPORT_TYPES,
  recordExportDisplayStatus,
} from "@/domain/record-exports/recordExport";
import { recordExportFormSchema } from "@/domain/record-exports/schema";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import {
  graphqlEnumValues,
  graphqlNameEnumValues,
} from "@/features/graphql/presentation/enumValues";
import {
  AppGraphqlError,
  notFoundError,
  parseGraphqlInput,
  rateLimitedError,
} from "@/features/graphql/presentation/errors";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import { defineSavePayload } from "@/features/graphql/presentation/savePayload";
import { householdRef } from "@/features/households/presentation/graphql";
import { requireHousehold } from "@/features/households/presentation/graphqlAccess";
import { isRateLimited } from "@/infrastructure/rate-limits/rateLimiter";
import {
  getRecordExportListItem,
  listRecordExportsByHouseholds,
  RECORD_EXPORT_LIST_LIMIT,
  type RecordExportListItem,
} from "@/infrastructure/record-exports/queries";
import { RECORD_EXPORT_START_ERROR } from "./messages";
import { recordExportDownloadPath } from "./paths";
import { startRecordExport } from "./startRecordExport";

/** 記録の出力。ログイン中のユーザーが所属することを確かめた家の出力だけを返す */
const recordExportRef = graphqlObjectRef<RecordExportListItem>("RecordExport");

const recordExportsLoader = graphqlLoader<RecordExportListItem[]>(
  (householdIds, _args, { env }) =>
    listRecordExportsByHouseholds(householdIds, env.DB),
);

/** 1 つの家の出力の数の目安（クエリの上限を数えるのに使う） */
const TYPICAL_RECORD_EXPORTS = 10;

/** 画面に出す状態。処理中のまま止まったものは、失敗として扱う */
const displayStatus = (recordExport: RecordExportListItem) =>
  recordExportDisplayStatus(recordExport, new Date());

export function defineRecordExportGraphql(builder: GraphqlBuilder) {
  const RecordExportTypeEnum = builder.enumType("RecordExportType", {
    description:
      "出力できる記録の種類。MEDICATION は、服薬予定と投薬の記録の両方",
    values: graphqlNameEnumValues(RECORD_EXPORT_TYPES),
  });
  const RecordExportStatusEnum = builder.enumType("RecordExportStatus", {
    description: "RUNNING は処理中",
    values: graphqlEnumValues(["running", "completed", "failed"]),
  });
  const RecordExportFailureReasonEnum = builder.enumType(
    "RecordExportFailureReason",
    {
      description:
        "TOO_LARGE はファイルが大きすぎる（写真・動画を含めないか、記録の種類を減らす）、ERROR はそれ以外",
      values: graphqlEnumValues(RECORD_EXPORT_FAILURE_REASONS),
    },
  );

  builder.objectType(recordExportRef(builder), {
    description:
      "家の記録を CSV に書き出し、zip にまとめたもの。家のメンバーなら誰でもダウンロード・削除できる",
    fields: (t) => ({
      id: t.exposeID("id"),
      recordTypes: t.field({
        type: [RecordExportTypeEnum],
        resolve: ({ recordTypes }) => normalizeRecordExportTypes(recordTypes),
      }),
      includeMedia: t.exposeBoolean("includeMedia", {
        description: "写真・動画を含めるか",
      }),
      status: t.field({
        type: RecordExportStatusEnum,
        description:
          "RUNNING のあいだは、COMPLETED か FAILED になるまで読み直す",
        resolve: displayStatus,
      }),
      failureReason: t.field({
        type: RecordExportFailureReasonEnum,
        nullable: true,
        description: "status が FAILED のときだけ入る",
        resolve: (recordExport) =>
          displayStatus(recordExport) === "failed"
            ? (recordExport.failureReason ?? "error")
            : null,
      }),
      sizeBytes: t.exposeFloat("sizeBytes", {
        nullable: true,
        description:
          "zip の大きさ（バイト）。status が COMPLETED のときだけ入る",
      }),
      downloadUrl: t.string({
        nullable: true,
        description:
          "zip をダウンロードするパス。status が COMPLETED のときだけ入る。家のメンバーだけが読める。スマホアプリは Authorization ヘッダーを付けて読む",
        resolve: (recordExport) =>
          displayStatus(recordExport) === "completed"
            ? recordExportDownloadPath(
                recordExport.householdId,
                recordExport.id,
              )
            : null,
      }),
      requestedByName: t.exposeString("requestedByName", {
        description: "依頼した人の名前",
      }),
      requestedAt: t.expose("createdAt", { type: "DateTime" }),
      finishedAt: t.expose("finishedAt", { type: "DateTime", nullable: true }),
    }),
  });

  builder.objectField(householdRef(builder), "recordExports", (t) =>
    t.field({
      type: [recordExportRef(builder)],
      directives: { internal: {} },
      description: `記録の出力。新しい順に ${RECORD_EXPORT_LIST_LIMIT} 件まで`,
      complexity: { field: 1, multiplier: TYPICAL_RECORD_EXPORTS },
      resolve: async ({ id }, _args, ctx) =>
        (await recordExportsLoader(ctx, null).load(id)) ?? [],
    }),
  );

  const RequestRecordExportInput = builder.inputType(
    "RequestRecordExportInput",
    {
      fields: (t) => ({
        householdId: t.id({ required: true }),
        recordTypes: t.field({
          type: [RecordExportTypeEnum],
          required: true,
          description: "1 つ以上",
        }),
        includeMedia: t.boolean({
          defaultValue: false,
          description: "写真・動画を含めるか",
        }),
      }),
    },
  );
  builder.mutationField("requestRecordExport", (t) =>
    t.field({
      type: defineSavePayload(
        builder,
        "RecordExport",
        recordExportRef(builder),
        { field: "recordExport" },
      ),
      description:
        "記録の出力を依頼する。処理は応答の後も続くため、終わったかどうかは status で確かめる。処理中の出力は、家ごとに 1 つだけ",
      args: {
        input: t.arg({ type: RequestRecordExportInput, required: true }),
      },
      resolve: async (_root, { input }, ctx) => {
        const { householdId, ...values } = input;
        const { user, env } = ctx;
        const household = await requireHousehold(ctx, householdId);
        const parsed = parseGraphqlInput(recordExportFormSchema, values);
        // 出力ごとに zip を作って R2 に置くため、画面と合わせてユーザーごとに数える
        if (
          await isRateLimited("record-export", { userId: user.id }, { env })
        ) {
          throw rateLimitedError();
        }
        const result = await requestRecordExport(
          household.id,
          user.id,
          parsed,
          new Date(),
          env.DB,
        );
        if (!result.ok) {
          throw new AppGraphqlError("CONFLICT", result.error);
        }
        if (!(await startRecordExport(result.recordExportId, env, ctx.defer))) {
          throw new AppGraphqlError(
            "INTERNAL_SERVER_ERROR",
            RECORD_EXPORT_START_ERROR,
          );
        }
        const recordExport = await getRecordExportListItem(
          household.id,
          result.recordExportId,
          env.DB,
        );
        if (!recordExport) {
          // 依頼した直後に、家が削除された
          throw notFoundError("出力");
        }
        return { item: recordExport };
      },
    }),
  );

  builder.mutationField("deleteRecordExport", (t) =>
    t.id({
      description:
        "出力を削除し、その ID を返す。家のメンバーの誰もダウンロードできなくなる。記録そのものは削除しない。処理中の出力は削除できない",
      args: {
        householdId: t.arg.id({ required: true }),
        id: t.arg.id({ required: true }),
      },
      resolve: async (_root, { householdId, id }, ctx) => {
        const { user, env } = ctx;
        const household = await requireHousehold(ctx, householdId);
        if (!(await getRecordExportListItem(household.id, id, env.DB))) {
          throw notFoundError("出力");
        }
        const result = await deleteRecordExport(
          household.id,
          user.id,
          id,
          new Date(),
          env,
        );
        if (!result.ok) {
          throw new AppGraphqlError("CONFLICT", result.error);
        }
        return id;
      },
    }),
  );
}
