import { CalorieIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbPencil } from "react-icons/tb";
import { Badge, ButtonLink, IconButtonLink } from "@/components/ui";
import { SHED_AMOUNT_LABEL } from "@/features/brushing-records/domain/labels";
import {
  EXPENSE_CATEGORY_LABEL,
  formatYen,
} from "@/features/expenses/domain/labels";
import { listIntakeTotals } from "@/features/feeding-records/domain/calculations";
import {
  FEEDING_INTAKE_LABEL,
  FEEDING_MODE_LABEL,
} from "@/features/feeding-records/domain/labels";
import { formatFeedingItemAmountsOf } from "@/features/feeding-records/presentation/feedingItemAmounts";
import { FEEDING_INTAKE_ICON } from "@/features/feeding-records/presentation/intakeIcons";
import { FoodProductImage } from "@/features/food-products/presentation/FoodProductImage";
import {
  fromGraphqlEnum,
  fromGraphqlNameEnum,
} from "@/features/graphql/presentation/enumValues";
import { toMediaAssetViews } from "@/features/media/presentation/graphqlMedia";
import { MediaThumbnailStrip } from "@/features/media/presentation/MediaThumbnailStrip";
import { MemoLabelList } from "@/features/memo-records/presentation/MemoLabelChip";
import { CONSISTENCY_LABEL } from "@/features/poop-records/domain/labels";
import { toRecordContributions } from "@/features/record-contributors/presentation/graphqlContributions";
import { RecordContributors } from "@/features/record-contributors/presentation/RecordContributors";
import { STATUS_LABEL } from "@/features/symptoms/domain/labels";
import { SUBJECTIVE_AMOUNT_LABEL } from "@/features/water-records/domain/labels";
import {
  formatBcs,
  isBodyConditionScore,
} from "@/features/weight-records/domain/labels";
import {
  formatAdoptionRecord,
  formatBirthdayRecord,
  formatMemorialRecord,
} from "../domain/anniversaries";
import { TIMELINE_TYPE_ICON, TIMELINE_TYPE_LABEL } from "../domain/labels";
import { isTimelineAnniversaryType } from "../domain/timelineEntry";
import styles from "./TimelineEntryCard.module.css";
import type { TimelineEntriesQuery } from "./timeline.generated";

export type TimelineEntryNode = NonNullable<
  TimelineEntriesQuery["cat"]
>["timeline"]["edges"][number]["node"];

type TimelineRecordNode = TimelineEntryNode["record"];

type RecordOf<Name extends TimelineRecordNode["__typename"]> = Extract<
  TimelineRecordNode,
  { __typename: Name }
>;

type TimelineEntryCardProps = {
  catId: string;
  entry: TimelineEntryNode;
  isFirst: boolean;
  isLast: boolean;
  /** true なら編集の導線を出さない（メモリーへ移した猫のタイムライン） */
  readOnly?: boolean;
};

export function TimelineEntryCard({
  catId,
  entry,
  isFirst,
  isLast,
  readOnly = false,
}: TimelineEntryCardProps) {
  const { occurredDate, occurredTime, record } = entry;
  const type = fromGraphqlNameEnum(entry.type);
  const Icon = TIMELINE_TYPE_ICON[type];
  // 記念日は時刻を持たないため、日付だけを表示する
  const occurredAt = [occurredDate, occurredTime].filter(Boolean);
  const occurredAtLabel = occurredAt.join(" ");
  const media = "media" in record ? toMediaAssetViews(record.media) : [];
  // 記念日は猫の生年月日・お迎え日・メモリーへ移した日から求めるため、編集先は猫のプロフィールになる
  const editLabel = isTimelineAnniversaryType(type)
    ? "ねこのプロフィールを編集する"
    : "編集する";

  return (
    <div className={styles.row}>
      <div className={styles.rail} aria-hidden="true">
        <span
          className={styles.railLine}
          data-hidden={isFirst ? "true" : undefined}
        />
        <span className={styles.dot}>
          <Icon />
        </span>
        <span
          className={styles.railLine}
          data-hidden={isLast ? "true" : undefined}
        />
      </div>
      <article
        className={styles.card}
        aria-label={`${TIMELINE_TYPE_LABEL[type]} ${occurredAtLabel}`}
      >
        <div className={styles.header}>
          <Badge color="accent">{TIMELINE_TYPE_LABEL[type]}</Badge>
          <div className={styles.headerActions}>
            <time className={styles.occurredAt} dateTime={occurredAt.join("T")}>
              {occurredAtLabel}
            </time>
            {"contributions" in record ? (
              <RecordContributors
                contributors={toRecordContributions(record.contributions)}
              />
            ) : null}
            {readOnly ? null : (
              <IconButtonLink
                href={getEditHref(catId, record)}
                icon={TbPencil}
                aria-label={editLabel}
                title={editLabel}
              />
            )}
          </div>
        </div>
        {media.length > 0 ? (
          <div className={styles.media}>
            <MediaThumbnailStrip
              assets={media}
              title={`${TIMELINE_TYPE_LABEL[type]}の添付`}
            />
          </div>
        ) : null}
        {renderBody(catId, record)}
      </article>
    </div>
  );
}

function getEditHref(catId: string, record: TimelineRecordNode): string {
  switch (record.__typename) {
    case "TimelineMemorial":
    case "TimelineBirthday":
    case "TimelineAdoption":
      return `/cats/${catId}/edit`;
    case "FeedingRecord":
      return `/cats/${catId}/feeding-records/${record.id}/edit`;
    case "PoopRecord":
      return `/cats/${catId}/poop-records/${record.id}/edit`;
    case "WeightRecord":
      return `/cats/${catId}/weight-records/${record.id}/edit`;
    case "VomitRecord":
      return `/cats/${catId}/vomit-records/${record.id}/edit`;
    case "WaterRecord":
      return `/cats/${catId}/water-records/${record.id}/edit`;
    case "ShampooRecord":
      return `/cats/${catId}/shampoo-records/${record.id}/edit`;
    case "BrushingRecord":
      return `/cats/${catId}/brushing-records/${record.id}/edit`;
    case "CleaningRecord":
      return `/cats/${catId}/cleaning/targets/${record.cleaningTarget.id}/records/${record.id}/edit`;
    case "Symptom":
      return `/cats/${catId}/symptoms/${record.id}/edit`;
    case "MedicationDose":
      return `/cats/${catId}/medications/${record.medicationId}/doses/${record.id}/edit`;
    case "HospitalVisit":
      return `/cats/${catId}/hospital-visits/${record.id}/edit`;
    case "Expense":
      return `/cats/${catId}/expenses/${record.id}/edit`;
    case "MemoRecord":
      return `/cats/${catId}/memo-records/${record.id}/edit`;
    default: {
      const exhaustiveCheck: never = record;
      return exhaustiveCheck;
    }
  }
}

function renderBody(catId: string, record: TimelineRecordNode) {
  switch (record.__typename) {
    case "TimelineMemorial":
      return (
        <div className={styles.body}>
          <p>{formatMemorialRecord()}</p>
        </div>
      );
    case "TimelineBirthday":
      return (
        <div className={styles.body}>
          <p>{formatBirthdayRecord(record)}</p>
        </div>
      );
    case "TimelineAdoption":
      return (
        <div className={styles.body}>
          <p>{formatAdoptionRecord(record)}</p>
        </div>
      );
    case "FeedingRecord": {
      const { totals } = record;
      const mode = fromGraphqlEnum(record.mode);
      return (
        <div className={styles.body}>
          <ul className={styles.feedingImages}>
            {record.items.map((item) => (
              <li key={item.id}>
                <FoodProductImage
                  name={item.foodProductName}
                  thumbnailUrl={item.foodProduct?.image?.thumbnailUrl}
                />
              </li>
            ))}
          </ul>
          {mode === "approximate" ? (
            // あいまいモードは、合計だけでは選んだ段階がわからないため、段階の量も並べる
            <ul
              className={styles.feedingLevels}
              aria-label={FEEDING_MODE_LABEL[mode]}
            >
              {record.items.map((item) => {
                const amounts = formatFeedingItemAmountsOf(mode, item);
                return (
                  <li key={item.id}>
                    {`${item.foodProductName}：与えた量 ${amounts.given}・残した量 ${amounts.leftover}`}
                  </li>
                );
              })}
            </ul>
          ) : null}
          {totals ? (
            <dl className={styles.summary} aria-label="食事の合計（推定）">
              {listIntakeTotals({
                totalIntakeG: totals.intakeG,
                totalIntakeMl: totals.intakeMl,
              }).map(({ unit, total }) => (
                <div key={unit}>
                  <dt>
                    <ScaledIcon
                      icon={FEEDING_INTAKE_ICON[unit]}
                      aria-hidden="true"
                      size={18}
                    />
                    {FEEDING_INTAKE_LABEL[unit]}
                    <span className={styles.estimate}>（推定）</span>
                  </dt>
                  <dd>
                    {total}
                    <span>{unit}</span>
                  </dd>
                </div>
              ))}
              <div>
                <dt>
                  <ScaledIcon icon={CalorieIcon} aria-hidden="true" size={18} />
                  カロリー
                  <span className={styles.estimate}>（推定）</span>
                </dt>
                <dd>
                  {totals.kcal.toFixed(1)}
                  <span>kcal</span>
                </dd>
              </div>
            </dl>
          ) : null}
          {record.memo ? <p>{record.memo}</p> : null}
        </div>
      );
    }
    case "PoopRecord": {
      return (
        <div className={styles.body}>
          <p>
            {CONSISTENCY_LABEL[fromGraphqlEnum(record.consistency)]}
            {record.hasBlood ? "・血液あり" : ""}
            {record.hasForeignObject ? "・異物あり" : ""}
          </p>
        </div>
      );
    }
    case "WeightRecord": {
      return (
        <div className={styles.body}>
          <p>
            {record.catWeightKg.toFixed(2)} kg
            {isBodyConditionScore(record.bcs)
              ? `・${formatBcs(record.bcs)}`
              : ""}
            {record.memo ? `・${record.memo}` : ""}
          </p>
        </div>
      );
    }
    case "VomitRecord": {
      return (
        <div className={styles.body}>
          <p>
            {[
              record.hasBlood ? "血液あり" : null,
              record.hasForeignObject ? "異物あり" : null,
            ]
              .filter(Boolean)
              .join("・")}
          </p>
        </div>
      );
    }
    case "WaterRecord": {
      return (
        <div className={styles.body}>
          <p>
            {record.estimatedIntakeMl != null
              ? `推定飲水量 ${record.estimatedIntakeMl}ml${
                  record.hasSpill ? "（こぼれあり・参考値）" : ""
                }`
              : `給水量 ${record.suppliedAmountMl}ml`}
            {record.subjectiveAmount
              ? `・${SUBJECTIVE_AMOUNT_LABEL[fromGraphqlEnum(record.subjectiveAmount)]}`
              : ""}
          </p>
        </div>
      );
    }
    case "ShampooRecord": {
      return record.memo ? (
        <div className={styles.body}>
          <p>{record.memo}</p>
        </div>
      ) : null;
    }
    case "BrushingRecord": {
      const summary = formatBrushingSummary(record);
      return summary ? (
        <div className={styles.body}>
          <p>{summary}</p>
        </div>
      ) : null;
    }
    case "CleaningRecord": {
      return (
        <div className={styles.body}>
          <p>
            {record.cleaningTarget.name}
            {record.memo ? `・${record.memo}` : ""}
          </p>
        </div>
      );
    }
    case "Symptom": {
      return (
        <div className={styles.body}>
          <p>
            {record.symptomType}（{STATUS_LABEL[fromGraphqlEnum(record.status)]}
            ）
          </p>
          {record.hospitalVisitId ? (
            <ButtonLink
              href={`/cats/${catId}/hospital-visits/${record.hospitalVisitId}/edit`}
              variant="secondary"
            >
              関連する通院記録
            </ButtonLink>
          ) : null}
        </div>
      );
    }
    case "MedicationDose": {
      return (
        <div className={styles.body}>
          <p>
            {record.medication?.name}（
            {record.wasAdministered ? "投薬できた" : "投薬できなかった"}）
          </p>
        </div>
      );
    }
    case "HospitalVisit": {
      return (
        <div className={styles.body}>
          <p>{record.reason}</p>
          {record.symptomId ? (
            <ButtonLink
              href={`/cats/${catId}/symptoms/${record.symptomId}/edit`}
              variant="secondary"
            >
              関連する症状記録
            </ButtonLink>
          ) : null}
        </div>
      );
    }
    case "Expense": {
      return (
        <div className={styles.body}>
          <p>
            {EXPENSE_CATEGORY_LABEL[fromGraphqlEnum(record.category)]}・
            {formatYen(record.amountYen)}
            {record.memo ? `・${record.memo}` : ""}
          </p>
        </div>
      );
    }
    case "MemoRecord":
      return (
        <div className={styles.body}>
          <MemoLabelList labels={record.labels} />
          <p className={styles.memoContent}>{record.content}</p>
        </div>
      );
    default: {
      const exhaustiveCheck: never = record;
      return exhaustiveCheck;
    }
  }
}

/** ブラッシング記録の入力された項目（チェックは付けたもの）を「・」でつなぐ */
function formatBrushingSummary(record: RecordOf<"BrushingRecord">): string {
  return [
    record.durationMinutes != null ? `${record.durationMinutes}分` : null,
    record.shedAmount
      ? `抜け毛${SHED_AMOUNT_LABEL[fromGraphqlEnum(record.shedAmount)]}`
      : null,
    record.hasMats ? "毛玉やもつれあり" : null,
    record.hasSkinIssue ? "皮膚の異常あり" : null,
    record.memo,
  ]
    .filter(Boolean)
    .join("・");
}
