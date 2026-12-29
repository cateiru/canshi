import type { ComponentType, ReactNode } from "react";
import type { IconBaseProps } from "react-icons";
import { TbChevronRight } from "react-icons/tb";
import { AnchorLink, type LinkComponentProps } from "../Link/Link";
import { ScaledIcon } from "../ScaledIcon/ScaledIcon";
import styles from "./HighlightCard.module.css";

export type HighlightCardProps = LinkComponentProps & {
  /** もとになる記録。2 つの記録をまたぐときは、2 つ渡す */
  records: { name: string; icon: ComponentType<IconBaseProps> }[];
  text: string;
  /** 移る先。省略すると、リンクにせず右矢印も出さない */
  href?: string;
  /** 文の下に置くグラフ（`charts/`）。グラフの色はこのカードが決めるため、必ずカードに載せる */
  children?: ReactNode;
};

/**
 * 記録からわかったことを伝えるカード。もとになる記録のアイコンと名前・文・グラフを縦に並べる。
 * `href` があるものは、カードのどこを押しても移れる
 */
export function HighlightCard({
  records,
  text,
  href,
  children,
  linkComponent: Link = AnchorLink,
}: HighlightCardProps) {
  return (
    <article className={styles.card} data-linked={href ? true : undefined}>
      <p className={styles.header}>
        <span className={styles.icons} aria-hidden="true">
          {records.map(({ name, icon }) => (
            <ScaledIcon key={name} icon={icon} size={24} />
          ))}
        </span>
        <span className={styles.name}>
          {records.map(({ name }) => name).join("と")}
        </span>
        {href ? (
          <ScaledIcon
            className={styles.chevron}
            icon={TbChevronRight}
            size={20}
            aria-hidden="true"
          />
        ) : null}
      </p>
      <p className={styles.text}>
        {href ? (
          // 文だけをリンクにして、押せる範囲を CSS でカード全体に広げる。カードごとリンクにすると、
          // グラフの文字まですべてつながった、長いリンクの名前になるため
          <Link href={href} className={styles.link}>
            {text}
          </Link>
        ) : (
          text
        )}
      </p>
      {children}
    </article>
  );
}
