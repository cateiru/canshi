"use client";

import { TbChevronRight } from "react-icons/tb";
import { ButtonLink } from "@/components/ui";
import { useViewer } from "@/features/auth/presentation/ViewerProvider";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import styles from "./HelpShortcuts.module.css";
import { HelpShortcutsDocument } from "./helpShortcuts.generated";
import { buildHelpShortcuts, type HelpShortcutTarget } from "./shortcuts";

type HelpShortcutsProps = {
  target: HelpShortcutTarget;
};

/**
 * ヘルプの手順に添える、ログイン中のユーザーの家・ねこの画面への導線（`shortcuts.ts`）。
 * ログインしていないときや、開く先がないとき、読めなかったときは何も出さない
 */
export function HelpShortcuts({ target }: HelpShortcutsProps) {
  const { viewer } = useViewer();
  const query = useGraphqlQuery(
    HelpShortcutsDocument,
    {},
    // 記事を開いているあいだにログインが切れても、ログイン画面へ移さず、導線だけを消す
    { allowsGuest: true, enabled: viewer != null },
  );
  const shortcuts = buildHelpShortcuts(
    target,
    query.status === "success" ? query.data : null,
  );
  if (viewer && query.status === "loading") {
    // 記事を読む邪魔にならないよう、読み込み中の表示は出さない
    return <span aria-busy="true" />;
  }
  if (shortcuts.length === 0) {
    return null;
  }

  return (
    <ul className={styles.list}>
      {shortcuts.map((shortcut) => (
        <li key={shortcut.href}>
          <ButtonLink href={shortcut.href} rightIcon={TbChevronRight}>
            {shortcut.label}
          </ButtonLink>
        </li>
      ))}
    </ul>
  );
}
