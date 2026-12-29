import { splitAnnouncementBody } from "@/domain/announcements/bodyLinks";
import styles from "./AnnouncementBody.module.css";

type AnnouncementBodyProps = {
  body: string;
};

/** 運営からのお知らせの本文。改行をそのまま表示し、本文の中の URL をリンクにする */
export function AnnouncementBody({ body }: AnnouncementBodyProps) {
  return (
    <p className={styles.body}>
      {splitAnnouncementBody(body).map(({ type, value }, index) =>
        type === "url" ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: 並びは本文から決まり、入れ替わらない
          <a key={index} href={value} className={styles.link}>
            {value}
          </a>
        ) : (
          value
        ),
      )}
    </p>
  );
}
