import type { CSSProperties, ReactNode } from "react";
import styles from "./AnchoredText.module.css";

type AnchoredTextProps = {
  /** 文字の中央を置く位置。左端が 0、右端が 1 */
  position: number;
  className?: string;
  /** 文字を置く箱の指定。`AxisLabels` が、ほかの文字と重なるときに隠すのに使う */
  style?: CSSProperties;
  children: ReactNode;
  "aria-hidden"?: boolean;
};

/**
 * 棒の上の値のように、横の位置を決めて置く文字。端に近いときは、はみ出さないよう内側に寄せる。
 *
 * 文字の幅を測らずに寄せるため、中央が `position` になる、できるだけ広い箱の真ん中に置く。文字が箱より広いときは、
 * 外側の端（左半分なら左端、右半分なら右端）をそろえたまま、内側へはみ出す。
 * 親は、`AnchoredText.module.css` の `.line` にする
 */
export function AnchoredText({
  position,
  className,
  style,
  children,
  ...props
}: AnchoredTextProps) {
  return (
    <span
      className={styles.box}
      data-side={position > 0.5 ? "right" : "left"}
      style={{
        marginLeft: `${Math.max(position * 2 - 1, 0) * 100}%`,
        width: `${Math.min(position, 1 - position) * 200}%`,
        ...style,
      }}
      {...props}
    >
      <span className={[styles.text, className].filter(Boolean).join(" ")}>
        {children}
      </span>
    </span>
  );
}
