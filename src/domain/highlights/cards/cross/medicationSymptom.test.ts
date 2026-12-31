import { expect, it } from "vitest";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { medicationSources } from "@/testing/highlights/medicationSources";
import { changedAt, symptomSources } from "@/testing/highlights/symptomSources";
import { MEDICATION_SYMPTOM_HIGHLIGHTS } from "./medicationSymptom";

type Symptom = Parameters<typeof symptomSources>[number];
type Medication = Parameters<typeof medicationSources>[number];

const TODAY = "2026-12-22";
const SYMPTOM_ID = "symptom-0";

/** 12 月 10 日に始まり、12 月 18 日に「改善」になった症状 */
const IMPROVED: Symptom = {
  onset: "2026-12-10",
  changes: [
    ["2026-12-10", "ongoing"],
    ["2026-12-18", "improving"],
  ],
};
/** 「改善」になった日が 5 日目になる薬 */
const EYE_DROPS: Medication = { symptomId: SYMPTOM_ID, start: "2026-12-14" };

const evaluate = (
  symptoms: Symptom[],
  medications: Medication[],
  today = TODAY,
) =>
  evaluateHighlightSet(MEDICATION_SYMPTOM_HIGHLIGHTS, {
    today,
    sources: {
      ...symptomSources(...symptoms),
      ...medicationSources(...medications),
    },
  });

const textOf = (...args: Parameters<typeof evaluate>) =>
  evaluate(...args).map(({ text }) => text);

const IMPROVED_TEXT =
  "「目薬」を始めて5日目に、「涙目」が「改善」になりました。";

it("薬を始めてから何日目に症状がよくなったかを、進み具合の線で伝える", () => {
  expect(evaluate([IMPROVED], [EYE_DROPS])).toEqual([
    {
      kind: "medicationSymptomImproved",
      group: "difference",
      recordTypes: ["medicationDose", "symptom"],
      recordedAt: changedAt("2026-12-18", 1),
      hides: [
        { kind: "symptomStatusChanged", topic: "涙目" },
        { kind: "symptomResolved", topic: "涙目" },
      ],
      text: IMPROVED_TEXT,
      chart: {
        type: "progress",
        startLabel: "開始",
        currentLabel: "改善",
        endLabel: "きょう",
        progress: 4 / 8,
      },
    },
  ]);
});

it("よくなった日から 7 日間だけ出す", () => {
  expect(evaluate([IMPROVED], [EYE_DROPS], "2026-12-18")).toMatchObject([
    { text: IMPROVED_TEXT, chart: { progress: 1 } },
  ]);
  expect(textOf([IMPROVED], [EYE_DROPS], "2026-12-24")).toEqual([
    IMPROVED_TEXT,
  ]);
  expect(textOf([IMPROVED], [EYE_DROPS], "2026-12-25")).toEqual([]);
});

it("解消したときも出す。「継続中」に戻ったとき・解消した後にまた始まったときは出さない", () => {
  const texts = (...changes: NonNullable<Symptom["changes"]>) =>
    textOf(
      [{ ...IMPROVED, changes: [["2026-12-10", "ongoing"], ...changes] }],
      [EYE_DROPS],
    );

  expect(texts(["2026-12-18", "resolved"])).toEqual([
    "「目薬」を始めて5日目に、「涙目」が「解消」になりました。",
  ]);
  expect(texts(["2026-12-16", "improving"], ["2026-12-18", "ongoing"])).toEqual(
    [],
  );
  expect(
    texts(["2026-12-16", "resolved"], ["2026-12-18", "improving"]),
  ).toEqual([]);
});

it("状態が変わっていない症状と、作成したときから「改善」の症状では出さない", () => {
  expect(textOf([{ onset: "2026-12-10" }], [EYE_DROPS])).toEqual([]);
  expect(
    textOf(
      [{ onset: "2026-12-10", changes: [["2026-12-18", "improving"]] }],
      [EYE_DROPS],
    ),
  ).toEqual([]);
});

it("その症状にひもづく薬だけを使う", () => {
  const texts = (symptomId?: string) =>
    textOf(
      [IMPROVED, { name: "下痢", onset: "2026-12-11" }],
      [{ ...EYE_DROPS, symptomId }],
    );

  expect(texts(SYMPTOM_ID)).toEqual([IMPROVED_TEXT]);
  expect(texts("symptom-1")).toEqual([]);
  expect(texts()).toEqual([]);
});

it("よくなった日より前に始め、その日にもあげていた薬だけを使う", () => {
  const texts = (values: Partial<Medication>) =>
    textOf([IMPROVED], [{ ...EYE_DROPS, ...values }]);

  expect(texts({ start: "2026-12-17" })).toEqual([
    "「目薬」を始めて2日目に、「涙目」が「改善」になりました。",
  ]);
  expect(texts({ start: "2026-12-18" })).toEqual([]);
  expect(texts({ end: "2026-12-18" })).toEqual([IMPROVED_TEXT]);
  expect(texts({ end: "2026-12-17" })).toEqual([]);
  expect(texts({ archived: "2026-12-18" })).toEqual([IMPROVED_TEXT]);
  expect(texts({ archived: "2026-12-17" })).toEqual([]);
});

it("薬がいくつもあれば、いちばん後に始めたものにし、同じ日に始めたものは名前を並べる", () => {
  const older = { ...EYE_DROPS, name: "軟膏", start: "2026-12-11" };

  expect(textOf([IMPROVED], [older, EYE_DROPS])).toEqual([IMPROVED_TEXT]);
  expect(
    textOf([IMPROVED], [older, EYE_DROPS, { ...EYE_DROPS, name: "抗生剤" }]),
  ).toEqual([
    "「目薬」「抗生剤」を始めて5日目に、「涙目」が「改善」になりました。",
  ]);
});

it("症状がいくつもあれば、いちばん新しくよくなったものを伝える", () => {
  expect(
    textOf(
      [
        IMPROVED,
        {
          name: "下痢",
          onset: "2026-12-11",
          changes: [
            ["2026-12-11", "ongoing"],
            ["2026-12-20", "resolved"],
          ],
        },
      ],
      [
        EYE_DROPS,
        { name: "整腸剤", symptomId: "symptom-1", start: "2026-12-12" },
      ],
    ),
  ).toEqual(["「整腸剤」を始めて9日目に、「下痢」が「解消」になりました。"]);
});
