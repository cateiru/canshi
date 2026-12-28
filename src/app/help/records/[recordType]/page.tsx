import type { MetaFunction } from "react-router";
import { HelpArticle } from "@/features/help/HelpArticle";
import styles from "@/features/help/HelpContent.module.css";
import { HelpScreenshot } from "@/features/help/HelpScreenshot";
import { findRecordHelp } from "@/features/help/recordHelps";
import { recordHelpSlug } from "@/features/help/topics";
import { notFound } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { Surface } from "@/features/shared/Surface";

type RecordHelpPageProps = {
  params: { recordType: string };
};

export const meta: MetaFunction = (args) => {
  const record = findRecordHelp(args.params.recordType ?? "");
  return pageMeta({ title: record?.title ?? "ヘルプ", canonical: true })(args);
};

/** 記録の種類ごとのヘルプ。中身は `src/features/help/recordHelps.ts` に書く */
export default function RecordHelpPage({ params }: RecordHelpPageProps) {
  const { recordType } = params;
  const record = findRecordHelp(recordType);
  if (!record) {
    notFound();
  }

  return (
    <HelpArticle
      slug={recordHelpSlug(record.recordType)}
      parentSlug="records"
      lead={<p>{record.lead}</p>}
      related={["records", ...(record.related ?? [])]}
    >
      <HelpScreenshot
        name={record.screenshot.name}
        alt={record.screenshot.alt}
        caption={record.screenshot.caption}
      />

      <Surface title="記録できる項目" gap="md">
        <dl className={styles.terms}>
          {record.fields.map((field) => (
            <div key={field.label}>
              <dt>{field.label}</dt>
              <dd>{field.description}</dd>
            </div>
          ))}
        </dl>
      </Surface>

      {record.tips.length > 0 ? (
        <Surface title="ポイント" gap="md">
          <ul className={styles.points}>
            {record.tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </Surface>
      ) : null}
    </HelpArticle>
  );
}
