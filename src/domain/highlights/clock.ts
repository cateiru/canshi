const MS_PER_HOUR = 60 * 60 * 1000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

/**
 * 時刻で変わるカードに、今の時刻の代わりに渡すもの。求めたハイライトをいつまで使えるか（`validUntil`）を決めるために、
 * どの時刻に左右されるかを覚えておく。日時はどれも、記録の日時と同じ naive UTC
 */
export type HighlightClock = {
  /** `at` を過ぎたか（ちょうどその時刻も含む） */
  hasPassed: (at: Date) => boolean;
  /** `at` からたった時間。1 時間に満たない分は切り捨てる */
  hoursSince: (at: Date) => number;
  /** 記録が変わらなくても、求めた結果が変わる日時。遅くとも、日付が変わるとき */
  validUntil: () => Date;
};

export function createHighlightClock(now: Date): HighlightClock {
  let validUntil = endOfDay(now).getTime();
  const hasPassed = (at: Date) => {
    if (at.getTime() <= now.getTime()) {
      return true;
    }
    validUntil = Math.min(validUntil, at.getTime());
    return false;
  };
  return {
    hasPassed,
    hoursSince(at) {
      const hours = Math.floor((now.getTime() - at.getTime()) / MS_PER_HOUR);
      hasPassed(new Date(at.getTime() + (hours + 1) * MS_PER_HOUR));
      return hours;
    },
    validUntil: () => new Date(validUntil),
  };
}

/** きょうの終わり（あしたの 0 時）。`now` は naive UTC で渡す */
export function endOfDay(now: Date): Date {
  return new Date((Math.floor(now.getTime() / MS_PER_DAY) + 1) * MS_PER_DAY);
}
