import { householdFeedingRecordPath } from "@/domain/feeding-schedules/feedingRecordPath";
import type {
  HouseholdNotificationCandidate,
  NotificationCandidate,
  SymptomOngoingCandidate,
} from "./rules";

const SYMPTOM_STATUS_PHRASE: Record<SymptomOngoingCandidate["status"], string> =
  {
    ongoing: "継続中",
    improving: "改善中",
  };

export type NotificationMessage = {
  title: string;
  body: string;
  url: string;
};

/** 通知候補から、通知センター（`30`）・Web Push（`29`）で使う文言と遷移先 URL を組み立てる */
export function buildNotificationMessage(
  catName: string,
  candidate: NotificationCandidate,
): NotificationMessage {
  switch (candidate.kind) {
    case "birthday_yearly":
      return {
        title: `${catName}の${candidate.years}歳の誕生日`,
        body: `${catName}が${candidate.years}歳になりました`,
        url: `/cats/${candidate.catId}`,
      };
    case "birthday_half_year":
      return {
        title: `${catName}の生後${candidate.months}ヶ月`,
        body: `${catName}が生後${candidate.months}ヶ月を迎えました`,
        url: `/cats/${candidate.catId}`,
      };
    case "days_milestone":
      return {
        title: `${catName}の生後${candidate.days}日`,
        body: `${catName}が生後${candidate.days}日を迎えました`,
        url: `/cats/${candidate.catId}`,
      };
    case "shampoo_elapsed":
      return {
        title: `${catName}のシャンプーの時期です`,
        body: `前回のシャンプーから${candidate.elapsedMonths}ヶ月が経過しました`,
        url: `/cats/${candidate.catId}/shampoo-records`,
      };
    case "weight_measurement":
      return {
        title: `${catName}の体重測定のお願い`,
        body: `前回の体重測定から${candidate.elapsedDays}日が経過しました`,
        url: `/cats/${candidate.catId}/weight-records`,
      };
    case "cleaning_due":
      return {
        title: `${candidate.targetName}のお手入れの時期です`,
        body: `${catName}の${candidate.targetName}が予定日を迎えました`,
        url: `/cats/${candidate.catId}/cleaning/targets/${candidate.targetId}/records`,
      };
    case "symptom_ongoing":
      return {
        title: `${catName}の「${candidate.symptomType}」は解消しましたか？`,
        body: `「${candidate.symptomType}」の症状が「${SYMPTOM_STATUS_PHRASE[candidate.status]}」のまま${candidate.elapsedMonths}ヶ月が経過しました`,
        url: `/cats/${candidate.catId}/symptoms/${candidate.symptomId}/edit`,
      };
  }
}

/**
 * 記録がないときのリマインダーのタイトル。1 回目から順に使い、だんだん急かす。最後まで進んだら、
 * 次のごはんの時刻まで最後のものを使う
 */
const FEEDING_REMINDER_TITLES: ((cats: string) => string)[] = [
  () => "ごはんあげましたか？",
  () => "ごはんがまだ記録されていないようです",
  (cats) => `${cats}がごはんを欲しがっています`,
  (cats) => `いますぐ${cats}にごはんをあげましょう`,
  (cats) => `${cats}はおなかがぺこぺこです`,
  (cats) => `${cats}がずっとごはんを待っています`,
  (cats) => `${cats}のごはんを忘れていませんか？`,
  (cats) => `${cats}はもう待ちきれません！いますぐごはんをあげてください`,
];

/** 家の猫をまとめた呼び方。通知のタイトルが長くなりすぎないよう、3 匹以上は最初の猫の名前で「たまたち」とする */
function toCatsPhrase([first, ...others]: readonly [string, ...string[]]) {
  if (others.length === 0) {
    return first;
  }
  return others.length === 1 ? `${first}と${others[0]}` : `${first}たち`;
}

/**
 * 家についての通知の候補から、文言と遷移先 URL を組み立てる。`catNames` は、家の記録できる猫の名前。
 * 遷移先は家の URL にし、開いたときの家の猫から記録画面を決める（`householdFeedingRecordPath` を参照）
 */
export function buildHouseholdNotificationMessage(
  candidate: HouseholdNotificationCandidate,
  catNames: readonly [string, ...string[]],
): NotificationMessage {
  const url = householdFeedingRecordPath(candidate.householdId);
  switch (candidate.kind) {
    case "feeding_time":
      return {
        title: "ごはんの時間です",
        body: `${candidate.time}のごはんの時間になりました。ごはんをあげたら記録しておきましょう`,
        url,
      };
    case "feeding_not_recorded": {
      const { time, reminderCount } = candidate;
      const toTitle =
        FEEDING_REMINDER_TITLES[
          Math.min(reminderCount, FEEDING_REMINDER_TITLES.length) - 1
        ];
      return {
        title: toTitle(toCatsPhrase(catNames)),
        body: `${time}のごはんの時間から${reminderCount}時間たちましたが、記録がありません。あげていたら記録しておきましょう`,
        url,
      };
    }
  }
}
