import type { SymptomStatus } from "@/db/schema";
import type { HighlightSources } from "@/domain/highlights/sources";
import { combineDateTimeUtc } from "@/shared/datetime";

type SymptomFixture = {
  name?: string;
  /** 発症した日（YYYY-MM-DD） */
  onset: string;
  /**
   * 状態を保存した日（YYYY-MM-DD）と状態。古い順で、最初は作成したときのもの。同じ日に並べると、書いた順に
   * 変えたことになる
   */
  changes?: [day: string, status: SymptomStatus][];
  /** 状態の変化を残し始める前からある症状の、残し始めたときの状態。`changes` は、その後の変化だけになる */
  oldStatus?: SymptomStatus;
};

/** テスト用の、症状の記録と状態の変化。発症は 9 時、状態の保存は 12 時から 1 分ずつ後にする */
export function symptomSources(
  ...fixtures: SymptomFixture[]
): Pick<HighlightSources, "symptoms" | "symptomStatusChanges"> {
  const symptoms = fixtures.map(
    ({ name = "涙目", onset, changes = [], oldStatus }, index) => ({
      id: `symptom-${index}`,
      symptomType: name,
      onsetAt: combineDateTimeUtc(onset, "09:00"),
      status: changes.at(-1)?.[1] ?? oldStatus ?? "ongoing",
    }),
  );
  const symptomStatusChanges = fixtures.flatMap(
    ({ changes = [], oldStatus }, symptomIndex) =>
      changes.map(([day, status], index) => ({
        symptomId: `symptom-${symptomIndex}`,
        status,
        isInitial: index === 0 && oldStatus === undefined,
        changedAt: changedAt(day, index),
      })),
  );
  return {
    symptoms: symptoms.sort(
      (a, b) => a.onsetAt.getTime() - b.onsetAt.getTime(),
    ),
    symptomStatusChanges: symptomStatusChanges.sort(
      (a, b) => a.changedAt.getTime() - b.changedAt.getTime(),
    ),
  };
}

/** `symptomSources` の、`index` 番目の状態の変化の日時 */
export function changedAt(day: string, index: number): Date {
  return combineDateTimeUtc(day, `12:0${index}`);
}
