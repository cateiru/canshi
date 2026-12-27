"use client";

import { RecordExportIcon } from "@canshi/shared/ui/RecordIcons";
import { Alert, Breadcrumb, Heading, RecordEmptyState } from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound } from "@/features/navigation/router";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { RecordExportForm } from "./RecordExportForm";
import { RecordExportList } from "./RecordExportList";
import { RecordExportPolling } from "./RecordExportPolling";
import styles from "./RecordExportsPage.module.css";
import {
  RecordExportsPageDocument,
  RequestRecordExportDocument,
} from "./recordExports.generated";
import { submitRecordExport } from "./submitRecordExport";

/** 家の記録を CSV に書き出し、zip にまとめてダウンロードするページ */
export function RecordExportsPage({ householdId }: { householdId: string }) {
  const query = useGraphqlQuery(RecordExportsPageDocument, { householdId });
  const requestRecordExport = useGraphqlMutation(RequestRecordExportDocument);

  const requestExport = (formData: FormData) =>
    submitRecordExport(formData, async (input) => {
      try {
        await requestRecordExport({ input: { householdId, ...input } });
      } finally {
        // 断られたときも、ほかの人が始めた出力や、始められずに失敗した出力を一覧に出す
        await query.reload();
      }
    });

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { household } = query.data;
  if (!household) {
    notFound();
  }
  const { recordExports } = household;
  const isRunning = recordExports.some(({ status }) => status === "RUNNING");

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "設定", href: "/settings" },
          { label: "家の設定", href: "/settings/households" },
          {
            label: household.name,
            href: `/settings/households/${household.id}`,
          },
          { label: "記録の出力" },
        ]}
      />

      <RecordPageHeading icon={RecordExportIcon}>記録の出力</RecordPageHeading>

      <div className={styles.description}>
        <p>
          この家の記録を CSV ファイルに書き出し、zip
          ファイルにまとめてダウンロードできます。表計算ソフトで見返したり、ほかのアプリに移したりするときに使えます。
        </p>
        <p className={styles.note}>
          出力には時間がかかることがあります。このページを離れても出力は続き、完了すると家のメンバーの誰でもダウンロードできます。
        </p>
      </div>

      <Surface title="出力する" titleId="record-export-new-heading" gap="md">
        {isRunning ? (
          <Alert color="info">
            出力を処理しています。完了するまで、新しく出力することはできません。
          </Alert>
        ) : null}
        <RecordExportForm action={requestExport} isRunning={isRunning} />
      </Surface>

      <section
        aria-labelledby="record-exports-heading"
        className={styles.section}
      >
        <Heading level={2} size="md" id="record-exports-heading">
          出力したファイル
        </Heading>
        {recordExports.length > 0 ? (
          <RecordExportList
            householdId={household.id}
            recordExports={recordExports}
            reload={query.reload}
          />
        ) : (
          <RecordEmptyState icon={RecordExportIcon}>
            まだ出力したファイルはありません。
          </RecordEmptyState>
        )}
      </section>

      {isRunning ? <RecordExportPolling reload={query.reload} /> : null}
    </main>
  );
}
