/**
 * ごはんプリセットについて説明するヘルプページの URL。
 * 家の ID を渡すと、ヘルプページからその家のプリセットの登録・一覧へ進めるようにする
 */
export function feedingPresetHelpHref(householdId?: string): string {
  return householdId
    ? `/help/feeding-presets?householdId=${encodeURIComponent(householdId)}`
    : "/help/feeding-presets";
}

/** 家のプリセットの登録画面の URL。登録先の家を最初から選んでおく */
export function newFeedingPresetHref(householdId: string): string {
  return `/feeding-presets/new?householdId=${encodeURIComponent(householdId)}`;
}
