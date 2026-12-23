import { CalorieIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbPencil } from "react-icons/tb";
import { Badge, ButtonLink, IconButtonLink } from "@/components/ui";
import type { BrushingRecord } from "@/db/schema";
import { SHED_AMOUNT_LABEL } from "@/features/brushing-records/domain/labels";
import {
  EXPENSE_CATEGORY_LABEL,
  formatYen,
} from "@/features/expenses/domain/labels";
import {
  hasFeedingEstimates,
  listIntakeTotals,
  sumFeedingTotals,
} from "@/features/feeding-records/domain/calculations";
import {
  FEEDING_INTAKE_LABEL,
  FEEDING_MODE_LABEL,
  formatFeedingItemAmounts,
} from "@/features/feeding-records/domain/labels";
import { FEEDING_INTAKE_ICON } from "@/features/feeding-records/presentation/intakeIcons";
import { FoodProductImage } from "@/features/food-products/presentation/FoodProductImage";
import { MediaThumbnailStrip } from "@/features/media/presentation/MediaThumbnailStrip";
import { MemoLabelList } from "@/features/memo-records/presentation/MemoLabelChip";
import { CONSISTENCY_LABEL } from "@/features/poop-records/domain/labels";
import type { RecordContributions } from "@/features/record-contributors/domain/contributor";
import { RecordContributors } from "@/features/record-contributors/presentation/RecordContributors";
import {
  formatDateTimeUtc,
  splitDateTimeUtc,
} from "@/features/shared/datetime";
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
import {
  isTimelineAnniversaryType,
  type TimelineEntry,
} from "../domain/timelineEntry";
import styles from "./TimelineEntryCard.module.css";

type TimelineEntryCardProps = {
  catId: string;
  entry: TimelineEntry;
  isFirst: boolean;
  isLast: boolean;
  /** ごはん商品のサムネイル URL（商品ID -> URL）。タイムラインのごはん記録の画像表示に使う */
  foodProductImageUrls: Record<string, string>;
  /** 記録を作成・編集した人。記念日・履歴のない記録では undefined */
  contributors?: RecordContributions;
  /** true なら編集の導線を出さない（メモリーへ移した猫のタイムライン） */
  readOnly?: boolean;
};

export function TimelineEntryCard({
  catId,
  entry,
  isFirst,
  isLast,
  foodProductImageUrls,
  contributors,
  readOnly = false,
}: TimelineEntryCardProps) {
  const Icon = TIMELINE_TYPE_ICON[entry.type];
  // 記念日は時刻を持たないため、日付だけを表示する
  const occurredAtLabel = isTimelineAnniversaryType(entry.type)
    ? splitDateTimeUtc(entry.occurredAt).date
    : formatDateTimeUtc(entry.occurredAt);
  // 記念日は猫の生年月日・お迎え日・メモリーへ移した日から求めるため、編集先は猫のプロフィールになる
  const editLabel = isTimelineAnniversaryType(entry.type)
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
        aria-label={`${TIMELINE_TYPE_LABEL[entry.type]} ${occurredAtLabel}`}
      >
        <div className={styles.header}>
          <Badge color="accent">{TIMELINE_TYPE_LABEL[entry.type]}</Badge>
          <div className={styles.headerActions}>
            <time
              className={styles.occurredAt}
              dateTime={entry.occurredAt.toISOString()}
            >
              {occurredAtLabel}
            </time>
            <RecordContributors contributors={contributors} />
            {readOnly ? null : (
              <IconButtonLink
                href={getEditHref(catId, entry)}
                icon={TbPencil}
                aria-label={editLabel}
                title={editLabel}
              />
            )}
          </div>
        </div>
        {entry.media.length > 0 ? (
          <div className={styles.media}>
            <MediaThumbnailStrip
              assets={entry.media}
              title={`${TIMELINE_TYPE_LABEL[entry.type]}の添付`}
            />
          </div>
        ) : null}
        {renderBody(catId, entry, foodProductImageUrls)}
      </article>
    </div>
  );
}

function getEditHref(catId: string, entry: TimelineEntry): string {
  switch (entry.type) {
    case "memorial":
    case "birthday":
    case "adoption":
      return `/cats/${catId}/edit`;
    case "feeding":
      return `/cats/${catId}/feeding-records/${entry.record.id}/edit`;
    case "poop":
      return `/cats/${catId}/poop-records/${entry.record.id}/edit`;
    case "weight":
      return `/cats/${catId}/weight-records/${entry.record.id}/edit`;
    case "vomit":
      return `/cats/${catId}/vomit-records/${entry.record.id}/edit`;
    case "water":
      return `/cats/${catId}/water-records/${entry.record.id}/edit`;
    case "shampoo":
      return `/cats/${catId}/shampoo-records/${entry.record.id}/edit`;
    case "brushing":
      return `/cats/${catId}/brushing-records/${entry.record.id}/edit`;
    case "cleaning":
      return `/cats/${catId}/cleaning/targets/${entry.record.cleaningTargetId}/records/${entry.record.id}/edit`;
    case "symptom":
      return `/cats/${catId}/symptoms/${entry.record.id}/edit`;
    case "medicationDose":
      return `/cats/${catId}/medications/${entry.record.medicationId}/doses/${entry.record.id}/edit`;
    case "hospitalVisit":
      return `/cats/${catId}/hospital-visits/${entry.record.id}/edit`;
    case "expense":
      return `/cats/${catId}/expenses/${entry.record.id}/edit`;
    case "memo":
      return `/cats/${catId}/memo-records/${entry.record.id}/edit`;
    default: {
      const exhaustiveCheck: never = entry;
      return exhaustiveCheck;
    }
  }
}

function renderBody(
  catId: string,
  entry: TimelineEntry,
  foodProductImageUrls: Record<string, string>,
) {
  switch (entry.type) {
    case "memorial":
      return (
        <div className={styles.body}>
          <p>{formatMemorialRecord()}</p>
        </div>
      );
    case "birthday":
      return (
        <div className={styles.body}>
          <p>{formatBirthdayRecord(entry.record)}</p>
        </div>
      );
    case "adoption":
      return (
        <div className={styles.body}>
          <p>{formatAdoptionRecord(entry.record)}</p>
        </div>
      );
    case "feeding": {
      const { record } = entry;
      const totals = sumFeedingTotals(record.items);
      return (
        <div className={styles.body}>
          <ul className={styles.feedingImages}>
            {record.items.map((item) => (
              <li key={item.id}>
                <FoodProductImage
                  name={item.foodProductName}
                  thumbnailUrl={foodProductImageUrls[item.foodProductId]}
                />
              </li>
            ))}
          </ul>
          {record.mode === "approximate" ? (
            // あいまいモードは、合計だけでは選んだ段階がわからないため、段階の量も並べる
            <ul
              className={styles.feedingLevels}
              aria-label={FEEDING_MODE_LABEL[record.mode]}
            >
              {record.items.map((item) => {
                const amounts = formatFeedingItemAmounts(record.mode, item);
                return (
                  <li key={item.id}>
                    {`${item.foodProductName}：与えた量 ${amounts.given}・残した量 ${amounts.leftover}`}
                  </li>
                );
              })}
            </ul>
          ) : null}
          {hasFeedingEstimates(record.items) ? (
            <dl className={styles.summary} aria-label="食事の合計（推定）">
              {listIntakeTotals(totals).map(({ unit, total }) => (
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
                  {totals.totalKcal.toFixed(1)}
                  <span>kcal</span>
                </dd>
              </div>
            </dl>
          ) : null}
          {record.memo ? <p>{record.memo}</p> : null}
        </div>
      );
    }
    case "poop": {
      const { record } = entry;
      return (
        <div className={styles.body}>
          <p>
            {CONSISTENCY_LABEL[record.consistency]}
            {record.hasBlood ? "・血液あり" : ""}
            {record.hasForeignObject ? "・異物あり" : ""}
          </p>
        </div>
      );
    }
    case "weight": {
      const { record } = entry;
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
    case "vomit": {
      const { record } = entry;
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
    case "water": {
      const { record } = entry;
      return (
        <div className={styles.body}>
          <p>
            {record.estimatedIntakeMl != null
              ? `推定飲水量 ${record.estimatedIntakeMl}ml${
                  record.hasSpill ? "（こぼれあり・参考値）" : ""
                }`
              : `給水量 ${record.suppliedAmountMl}ml`}
            {record.subjectiveAmount
              ? `・${SUBJECTIVE_AMOUNT_LABEL[record.subjectiveAmount]}`
              : ""}
          </p>
        </div>
      );
    }
    case "shampoo": {
      const { record } = entry;
      return record.memo ? (
        <div className={styles.body}>
          <p>{record.memo}</p>
        </div>
      ) : null;
    }
    case "brushing": {
      const summary = formatBrushingSummary(entry.record);
      return summary ? (
        <div className={styles.body}>
          <p>{summary}</p>
        </div>
      ) : null;
    }
    case "cleaning": {
      const { record } = entry;
      return (
        <div className={styles.body}>
          <p>
            {record.cleaningTargetName}
            {record.memo ? `・${record.memo}` : ""}
          </p>
        </div>
      );
    }
    case "symptom": {
      const { record } = entry;
      return (
        <div className={styles.body}>
          <p>
            {record.symptomType}（{STATUS_LABEL[record.status]}）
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
    case "medicationDose": {
      const { record } = entry;
      return (
        <div className={styles.body}>
          <p>
            {record.medicationName}（
            {record.wasAdministered ? "投薬できた" : "投薬できなかった"}）
          </p>
        </div>
      );
    }
    case "hospitalVisit": {
      const { record } = entry;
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
    case "expense": {
      const { record } = entry;
      return (
        <div className={styles.body}>
          <p>
            {EXPENSE_CATEGORY_LABEL[record.category]}・
            {formatYen(record.amountYen)}
            {record.memo ? `・${record.memo}` : ""}
          </p>
        </div>
      );
    }
    case "memo":
      return (
        <div className={styles.body}>
          <MemoLabelList labels={entry.record.labels} />
          <p className={styles.memoContent}>{entry.record.content}</p>
        </div>
      );
    default: {
      const exhaustiveCheck: never = entry;
      return exhaustiveCheck;
    }
  }
}

/** ブラッシング記録の入力された項目（チェックは付けたもの）を「・」でつなぐ */
function formatBrushingSummary(record: BrushingRecord): string {
  return [
    record.durationMinutes != null ? `${record.durationMinutes}分` : null,
    record.shedAmount ? `抜け毛${SHED_AMOUNT_LABEL[record.shedAmount]}` : null,
    record.hasMats ? "毛玉やもつれあり" : null,
    record.hasSkinIssue ? "皮膚の異常あり" : null,
    record.memo,
  ]
    .filter(Boolean)
    .join("・");
}
