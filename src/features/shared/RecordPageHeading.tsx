import { type ReactNode, ViewTransition } from "react";
import type { IconType } from "react-icons";
import styles from "./RecordPageHeading.module.css";
import type { recordIconTransition } from "./recordIconTransition";

type RecordPageHeadingProps = {
  icon: IconType;
  /** 猫の詳細の記録の導線から移ってきたときに、そこからアイコンを動かす（記録のページだけで渡す） */
  iconTransition?: ReturnType<typeof recordIconTransition>;
  children: ReactNode;
};

export function RecordPageHeading({
  icon: Icon,
  iconTransition,
  children,
}: RecordPageHeadingProps) {
  const icon = <Icon className={styles.icon} aria-hidden="true" />;

  return (
    <h1 className={styles.heading}>
      {iconTransition ? (
        <ViewTransition {...iconTransition}>{icon}</ViewTransition>
      ) : (
        icon
      )}
      {children}
    </h1>
  );
}
