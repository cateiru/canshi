import { getBirthdayMilestone } from "@/features/cats/domain/birthday";
import { formatYm, shiftYm } from "@/features/shared/yearMonth";

/** 誕生日のエントリ。生まれた日そのもの（生後0ヶ月）も含む */
export type TimelineBirthdayRecord = {
  /** 記念日の日付（YYYY-MM-DD） */
  date: string;
  /** 生まれてからの月数。0 は生まれた日、12 の倍数は毎年の誕生日、1〜11 は1歳未満の毎月の記念日 */
  ageMonths: number;
};

/** お迎え記念日のエントリ。お迎えした日そのもの（0年）も含む */
export type TimelineAdoptionRecord = {
  /** 記念日の日付（YYYY-MM-DD） */
  date: string;
  /** お迎えしてからの年数。0 はお迎えした日 */
  years: number;
};

/** メモリーへ移した日のエントリ */
export type TimelineMemorialRecord = {
  /** メモリーへ移した日（YYYY-MM-DD） */
  date: string;
};

export type AnniversaryCat = {
  birthDate: string | null;
  adoptedAt: string | null;
  /** メモリーへ移した日（YYYY-MM-DD）。メモリーへ移していなければ null */
  memorialDate?: string | null;
};

export type MonthAnniversaries = {
  memorials: TimelineMemorialRecord[];
  birthdays: TimelineBirthdayRecord[];
  adoptions: TimelineAdoptionRecord[];
};

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * 指定した年月に含まれる誕生日・お迎え記念日・メモリーへ移した日を返す。
 * - 誕生日: 生まれた日、毎年の誕生日、1歳未満は毎月の生まれた日と同じ日
 * - お迎え記念日: お迎えした日と、毎年のお迎えした日と同じ日
 * - メモリーへ移した日: その日だけ。メモリーへ移した猫は、この日より後の記念日を返さない
 *
 * 誕生日のお祝い（`getBirthdayMilestone`）と同じ判定を使い、生まれた日がその月にない場合
 * （31日生まれの4月、2/29 生まれの非うるう年など）は月末の日を記念日にする。
 * 表示する月の日付だけで決まり、今日の日付には依存しない（未来の記念日も含む）
 */
export function listAnniversariesForMonth(
  cat: AnniversaryCat,
  year: number,
  month: number, // 1-12
): MonthAnniversaries {
  const memorials: TimelineMemorialRecord[] = [];
  const birthdays: TimelineBirthdayRecord[] = [];
  const adoptions: TimelineAdoptionRecord[] = [];
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  for (let day = 1; day <= daysInMonth; day++) {
    const date = `${year}-${pad2(month)}-${pad2(day)}`;
    const today = { year, month, day };

    if (cat.memorialDate != null) {
      if (date > cat.memorialDate) {
        break;
      }
      if (date === cat.memorialDate) {
        memorials.push({ date });
      }
    }

    if (cat.birthDate) {
      if (date === cat.birthDate) {
        birthdays.push({ date, ageMonths: 0 });
      } else {
        const milestone = getBirthdayMilestone(cat.birthDate, today);
        if (milestone) {
          birthdays.push({
            date,
            ageMonths:
              milestone.kind === "yearly"
                ? milestone.years * 12
                : milestone.months,
          });
        }
      }
    }

    if (cat.adoptedAt) {
      if (date === cat.adoptedAt) {
        adoptions.push({ date, years: 0 });
      } else {
        // 毎年の節目の判定（月末への繰り下げを含む）は誕生日と同じ規則を使う。
        // お迎え記念日は毎月の記念日を出さないため、年単位の節目だけを拾う
        const milestone = getBirthdayMilestone(cat.adoptedAt, today);
        if (milestone?.kind === "yearly") {
          adoptions.push({ date, years: milestone.years });
        }
      }
    }
  }

  return { memorials, birthdays, adoptions };
}

export type TimelineAnniversary =
  | ({ type: "memorial" } & TimelineMemorialRecord)
  | ({ type: "birthday" } & TimelineBirthdayRecord)
  | ({ type: "adoption" } & TimelineAdoptionRecord);

/** 記念日を求める月の数の上限。期間の終わりに遠い未来を指定されても、計算を終えられるようにする */
const MAX_ANNIVERSARY_MONTHS = 100 * 12;

/**
 * 期間（どちらの日も含む）の記念日を、すべて返す。日付は YYYY-MM-DD。
 * `from` が null なら、いちばん古い記念日から、`to` が null なら、今日までを返す
 */
export function listAnniversaries(
  cat: AnniversaryCat,
  { from, to }: { from: string | null; to: string | null },
  today: string,
): TimelineAnniversary[] {
  const [oldest] = [cat.birthDate, cat.adoptedAt, cat.memorialDate]
    .filter((date) => date != null)
    .sort();
  if (oldest === undefined) {
    return [];
  }
  const first = from !== null && from > oldest ? from : oldest;
  const last = to ?? today;
  const [year, month] = first.split("-").map(Number);
  const anniversaries: TimelineAnniversary[] = [];
  for (let i = 0; i < MAX_ANNIVERSARY_MONTHS; i++) {
    const current = shiftYm({ year, month }, i);
    if (`${formatYm(current)}-01` > last) {
      break;
    }
    const { memorials, birthdays, adoptions } = listAnniversariesForMonth(
      cat,
      current.year,
      current.month,
    );
    anniversaries.push(
      ...memorials.map((record) => ({ type: "memorial" as const, ...record })),
      ...birthdays.map((record) => ({ type: "birthday" as const, ...record })),
      ...adoptions.map((record) => ({ type: "adoption" as const, ...record })),
    );
  }
  return anniversaries.filter(({ date }) => date >= first && date <= last);
}

/** 誕生日エントリの表示用の文言（例: 「生まれた日」「3歳の誕生日」「生後3ヶ月」） */
export function formatBirthdayRecord(record: TimelineBirthdayRecord): string {
  if (record.ageMonths === 0) {
    return "生まれた日";
  }
  if (record.ageMonths % 12 === 0) {
    return `${record.ageMonths / 12}歳の誕生日`;
  }
  return `生後${record.ageMonths}ヶ月`;
}

/** お迎え記念日エントリの表示用の文言（例: 「お迎えした日」「お迎えして3年」） */
export function formatAdoptionRecord(record: TimelineAdoptionRecord): string {
  return record.years === 0 ? "お迎えした日" : `お迎えして${record.years}年`;
}

/** メモリーへ移した日のエントリの表示用の文言 */
export function formatMemorialRecord(): string {
  return "メモリーに移した日";
}
