import { DEFAULT_APPROXIMATE_RATE } from "@/domain/feeding-records/approximateAmounts";
import {
  FEEDING_MODE_LABEL,
  GIVEN_AMOUNT_LEVEL_LABEL,
  LEFTOVER_LEVEL_LABEL,
} from "@/domain/feeding-records/labels";
import { HelpArticle } from "@/presentation/help/HelpArticle";
import {
  type HelpComparisonRow,
  HelpComparisonTable,
} from "@/presentation/help/HelpComparisonTable";
import styles from "@/presentation/help/HelpContent.module.css";
import { HelpScreenshot } from "@/presentation/help/HelpScreenshot";
import { getHelpTopic } from "@/presentation/help/topics";
import { pageMeta } from "@/presentation/shared/pageMeta";
import { Surface } from "@/presentation/shared/Surface";

const SLUG = "feeding-modes";

export const meta = pageMeta({
  title: getHelpTopic(SLUG).title,
  canonical: true,
});

const givenAmountLevels = Object.values(GIVEN_AMOUNT_LEVEL_LABEL).join("・");
const leftoverLevels = Object.values(LEFTOVER_LEVEL_LABEL).join("・");

/** 厳格モード・あいまいモードでできることの星取り表（列は厳格モード・あいまいモードの順） */
const comparisonRows: HelpComparisonRow[] = [
  {
    label: "与えた量の記録",
    cells: [
      { available: true, note: "g・ml" },
      { available: true, note: "3段階" },
    ],
  },
  {
    label: "残した量の記録",
    cells: [
      { available: true, note: "g・ml" },
      { available: true, note: "3段階" },
    ],
  },
  {
    label: "はかりなしで記録",
    cells: [{ available: false }, { available: true }],
  },
  {
    label: "食べた量の計算",
    cells: [
      { available: true, note: "推定" },
      { available: "partial", note: "基準量から推定" },
    ],
  },
  {
    label: "カロリーの計算",
    cells: [
      { available: true, note: "推定" },
      { available: "partial", note: "基準量から推定" },
    ],
  },
  {
    label: "グラフに表示",
    cells: [{ available: true }, { available: true }],
  },
  {
    label: "ごはんプリセット",
    cells: [{ available: true }, { available: true }],
  },
  {
    label: "タイムラインで確認",
    cells: [{ available: true }, { available: true }],
  },
  {
    label: "AI エージェントで確認",
    cells: [
      { available: true },
      // 段階と推定値は読めるが、量った量は持たないため
      { available: "partial", note: "おおよその量" },
    ],
  },
];

export default function FeedingModesHelpPage() {
  return (
    <HelpArticle
      slug={SLUG}
      lead={
        <p>
          ごはん記録とごはんプリセットでは、量の記録方法を「
          {FEEDING_MODE_LABEL.strict}」と「{FEEDING_MODE_LABEL.approximate}
          」から選べます。量をきちんと量れる日は厳格モード、量れない日や手早く記録したい日はあいまいモード、というように記録ごとに使い分けられます。
        </p>
      }
      related={["records/feeding-records", "feeding-presets"]}
    >
      <Surface title="できることの比較" gap="md">
        <HelpComparisonTable
          caption={`${FEEDING_MODE_LABEL.strict}と${FEEDING_MODE_LABEL.approximate}でできることの比較`}
          columns={[FEEDING_MODE_LABEL.strict, FEEDING_MODE_LABEL.approximate]}
          rows={comparisonRows}
        />
      </Surface>

      <Surface title={FEEDING_MODE_LABEL.strict} gap="md">
        <ul className={styles.points}>
          <li>
            与えた量・残した量をグラム（g）で記録します。スープやミルクなど、量の単位を
            ml にした商品は ml で記録します。
          </li>
          <li>
            登録した商品のカロリーから、食べた量とカロリーを計算して記録します。ml
            の商品の量は、g の食べた量と分けて「飲んだ量」として計算します。
          </li>
          <li>
            ごはん記録のグラフに食べた量・カロリーの推移が表示されます。ml
            の商品を記録すると、飲んだ量の推移も表示できます。
          </li>
        </ul>
      </Surface>

      <Surface title={FEEDING_MODE_LABEL.approximate} gap="md">
        <ul className={styles.points}>
          <li>与えた量を「{givenAmountLevels}」の3段階で記録します。</li>
          <li>残した量を「{leftoverLevels}」の3段階で記録します。</li>
          <li>
            「{GIVEN_AMOUNT_LEVEL_LABEL.normal}
            」にあたる量を「基準量」として商品ごとに入力します。基準量は「記録方法」を開いたところにあります。
          </li>
          <li>
            「増減率」で、段階ごとの量の差を決められます。最初は
            {DEFAULT_APPROXIMATE_RATE}%で、与えた量の「
            {GIVEN_AMOUNT_LEVEL_LABEL.less}」は基準量より
            {DEFAULT_APPROXIMATE_RATE}%少なく、「{GIVEN_AMOUNT_LEVEL_LABEL.more}
            」は{DEFAULT_APPROXIMATE_RATE}%多く計算します。残した量の「
            {LEFTOVER_LEVEL_LABEL.little}」は与えた量の
            {DEFAULT_APPROXIMATE_RATE}%、「{LEFTOVER_LEVEL_LABEL.most}」は
            {100 - DEFAULT_APPROXIMATE_RATE}%を残したとみなします。
          </li>
          <li>
            基準量と増減率から、食べた量とカロリーを推定し、ごはん記録のグラフにも表示します。量っていないため、厳格モードより大まかな値になります。
          </li>
        </ul>
      </Surface>

      <div className={styles.screenshotRow}>
        <HelpScreenshot
          name="feeding-mode-strict"
          alt={`ごはんを記録する画面で「${FEEDING_MODE_LABEL.strict}」を選び、与えた量・残した量をグラムで入力している`}
          caption={FEEDING_MODE_LABEL.strict}
        />
        <HelpScreenshot
          name="feeding-mode-approximate"
          alt={`ごはんを記録する画面で「${FEEDING_MODE_LABEL.approximate}」を選び、基準量と増減率を入力して、与えた量・残した量を段階で選んでいる`}
          caption={FEEDING_MODE_LABEL.approximate}
        />
      </div>

      <Surface title="選び方のポイント" gap="md">
        <ul className={styles.points}>
          <li>
            記録方法は1回のごはん記録ごとに選びます。ごはんを記録する画面の「記録方法」を押すと開いて、切り替えられます。複数の商品を与えた場合も、その記録のすべての商品に同じ記録方法が使われます（商品ごとに分けることはできません）。
          </li>
          <li>
            ごはんプリセットにも記録方法を設定できます。プリセットを選ぶと、記録フォームの記録方法もプリセットに合わせて切り替わります。あいまいモードの基準量と増減率もプリセットに登録しておけるため、毎回入力せずに済みます。
          </li>
          <li>
            どちらの記録方法で記録したごはんも、タイムラインや外部の AI
            エージェント（MCP）から確認できます。
          </li>
        </ul>
      </Surface>
    </HelpArticle>
  );
}
