import { useEffect, useRef, useState } from "react";
import styles from "./RouteAnnouncer.module.css";
import { usePathname } from "./router";

/**
 * 別のページへ移ったことを、スクリーンリーダーに伝える。ページを読み込み直さずに中身だけを差し替えるため、
 * 伝えないと、移ったことに気付けない。移った先のページの title を読み上げる
 */
export function RouteAnnouncer() {
  const pathname = usePathname();
  const announcedPathname = useRef(pathname);
  const [title, setTitle] = useState("");

  useEffect(() => {
    // はじめに開いたページは、ブラウザが読み上げる
    if (announcedPathname.current === pathname) {
      return;
    }
    announcedPathname.current = pathname;
    setTitle(document.title);
  }, [pathname]);

  return (
    <p aria-live="assertive" className={styles.announcer}>
      {title}
    </p>
  );
}
