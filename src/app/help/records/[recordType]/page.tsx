import type { MetaFunction } from "react-router";
import { HelpArticle } from "@/presentation/help/HelpArticle";
import styles from "@/presentation/help/HelpContent.module.css";
import { HelpScreenshot } from "@/presentation/help/HelpScreenshot";
import { findRecordHelp } from "@/presentation/help/recordHelps";
import { recordHelpSlug } from "@/presentation/help/topics";
import { notFound } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";
import { Surface } from "@/presentation/shared/Surface";

type RecordHelpPageProps = {
  params: { recordType: string };
};

export const meta: MetaFunction = (args) => {
  const record = findRecordHelp(args.params.recordType ?? "");
  return pageMeta({ title: record?.title ?? "ヘルプ", canonical: true })(args);
};

/** 記録の種類ごとのヘルプ。中身は `src/presentation/help/recordHelps.ts` に書く */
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
