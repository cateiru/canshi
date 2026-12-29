import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { type ReactNode, useId, useState } from "react";
import {
  Button,
  Disclosure,
  DisclosurePanel,
  Heading,
} from "react-aria-components";
import { flushSync } from "react-dom";
import { TbAdjustments, TbChevronDown } from "react-icons/tb";
import { HelpTooltip, SegmentedControl } from "@/components/ui";
import { FEEDING_MODES, type FeedingMode } from "@/db/schema/feeding-modes";
import {
  FEEDING_MODE_HELP_HREF,
  FEEDING_MODE_LABEL,
} from "@/domain/feeding-records/labels";
import styles from "./FeedingModeField.module.css";

type FeedingModeFieldProps = {
  value: FeedingMode;
  onChange: (mode: FeedingMode) => void;
  errorMessage?: string;
  /**
   * 切り替えを折りたたみ、見出しの行に今のモードだけを出す（既定で閉じる）。
   * ごはん記録では切り替えることが少なく、プリセットを選んでも変わるため折りたたむ。
   * プリセットの登録では、プリセットに登録する項目のひとつなので折りたたまない
   */
  isCollapsible?: boolean;
  /** 選んだモードの設定（あいまいモードの基準量・増減率）。切り替えの下に出し、一緒に折りたたむ */
  settings?: ReactNode;
  /** 設定の入力エラー。送信のたびに別のオブジェクトを渡すと、閉じていても開いて見せる */
  settingsErrors?: object;
};

/**
 * ごはん記録・プリセットのフォームで「厳格モード」「あいまいモード」を選ぶ切り替え。
 * モードは記録（プリセット）単位で選び、すべての商品に同じモードが適用される。
 * 各モードの説明はフォームに並べず、見出しの「?」から開くヘルプページに任せる
 */
export function FeedingModeField({
  value,
  onChange,
  errorMessage,
  isCollapsible = false,
  settings,
  settingsErrors,
}: FeedingModeFieldProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [shownErrors, setShownErrors] = useState(settingsErrors);
  if (settingsErrors !== shownErrors) {
    setShownErrors(settingsErrors);
    if (settingsErrors) {
      setIsExpanded(true);
    }
  }

  const headingId = useId();
  const currentModeId = useId();

  const title = (
    <>
      <ScaledIcon
        icon={TbAdjustments}
        aria-hidden="true"
        size={18}
        className={styles.icon}
      />
      記録方法
    </>
  );
  const help = (
    <HelpTooltip
      aria-label="記録方法のヘルプ"
      label={`「${FEEDING_MODE_LABEL.strict}」「${FEEDING_MODE_LABEL.approximate}」とは？`}
      href={FEEDING_MODE_HELP_HREF}
    />
  );
  const control = (
    <SegmentedControl
      options={FEEDING_MODES}
      labels={FEEDING_MODE_LABEL}
      value={value}
      onChange={onChange}
      aria-label="記録方法"
    />
  );

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      {/* SegmentedControl は name を持たないため、選択中のモードを hidden で送る */}
      <input type="hidden" name="mode" value={value} />
      {isCollapsible ? (
        <Disclosure
          className={styles.disclosure}
          isExpanded={isExpanded}
          onExpandedChange={setIsExpanded}
        >
          <div className={styles.disclosureHeader}>
            <Heading id={headingId} level={2} className={styles.heading}>
              <Button
                slot="trigger"
                className={styles.trigger}
                aria-describedby={currentModeId}
              >
                {title}
              </Button>
            </Heading>
            <span className={styles.help}>{help}</span>
            <span className={styles.current}>
              <span id={currentModeId} className={styles.currentMode}>
                {FEEDING_MODE_LABEL[value]}
              </span>
              <ScaledIcon
                icon={TbChevronDown}
                aria-hidden="true"
                size={18}
                className={`${styles.icon} ${styles.chevron}`}
              />
            </span>
          </div>
          <DisclosurePanel>
            {/* 閉じたまま必須の設定が空だと、隠れた入力欄にはフォーカスできず、送信しても何も
                起きないように見える。入力欄がフォーカスを受け取る前に開いておく */}
            <div
              className={styles.panelInner}
              onInvalidCapture={() => flushSync(() => setIsExpanded(true))}
            >
              {control}
              {settings}
            </div>
          </DisclosurePanel>
        </Disclosure>
      ) : (
        <>
          <div className={styles.header}>
            <h2 id={headingId} className={styles.heading}>
              {title}
            </h2>
            {help}
          </div>
          {control}
          {settings}
        </>
      )}
      {errorMessage ? (
        <p className={styles.errorMessage}>{errorMessage}</p>
      ) : null}
    </section>
  );
}
