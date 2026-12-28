import { useLayoutEffect, useRef, useState, useTransition } from "react";
import { TbArrowDown, TbArrowsSort, TbArrowUp } from "react-icons/tb";
import { addToast, Button, IconButton, Modal } from "@/components/ui";
import type { FeedingPresetView } from "./feedingPresetView";
import styles from "./ReorderFeedingPresetsButton.module.css";

type ReorderFeedingPresetsButtonProps = {
  /** 1 つの家のプリセット。今の順番 */
  presets: FeedingPresetView[];
  /** 並べ替えた順の ID を保存する（`useGraphqlAction`）。保存できたら true */
  onReorder: (ids: string[]) => Promise<boolean>;
};

/** 家のプリセットの順番を変えるボタン。ダイアログの中で並べ替えて、まとめて保存する */
export function ReorderFeedingPresetsButton({
  presets,
  onReorder,
}: ReorderFeedingPresetsButtonProps) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <Button
        variant="ghost"
        leftIcon={TbArrowsSort}
        aria-haspopup="dialog"
        onPress={() => setOpen(true)}
      >
        並べ替える
      </Button>
      <Modal open={open} title="プリセットの並べ替え" onClose={close}>
        {/* 開くたびに、そのときの順番から始める */}
        <PresetOrderEditor
          presets={presets}
          onReorder={onReorder}
          onClose={close}
        />
      </Modal>
    </>
  );
}

const ROW_MOVE_DURATION_MS = 200;

function PresetOrderEditor({
  presets,
  onReorder,
  onClose,
}: ReorderFeedingPresetsButtonProps & { onClose: () => void }) {
  // 並べ替えているあいだに一覧が読み直されても、並べ替えの途中のものは変えない
  const [ordered, setOrdered] = useState(presets);
  const [moved, setMoved] = useState<{ id: string; offset: -1 | 1 } | null>(
    null,
  );
  const rows = useRef(new Map<string, HTMLLIElement>());
  const topsBeforeMove = useRef(new Map<string, number>());
  const [isPending, startTransition] = useTransition();

  const move = (index: number, offset: -1 | 1) => {
    topsBeforeMove.current = new Map(
      Array.from(rows.current, ([id, row]) => [id, row.offsetTop]),
    );
    const preset = ordered[index];
    setOrdered(
      ordered.toSpliced(index, 1).toSpliced(index + offset, 0, preset),
    );
    setMoved({ id: preset.id, offset });
  };

  useLayoutEffect(() => {
    if (!moved) {
      return;
    }
    const movedRow = rows.current.get(moved.id);
    // 行の並びが変わるとフォーカスが外れることがあるため、同じプリセットのボタンに戻し、続けて動かせるようにする。
    // 端まで動かして押せなくなったら、反対向きのボタンに移す
    const [up, down] = movedRow?.querySelectorAll("button") ?? [];
    const [pressed, opposite] = moved.offset < 0 ? [up, down] : [down, up];
    (pressed?.disabled ? opposite : pressed)?.focus();
    // フォーカスが外れていなければ focus ではスクロールしないため、動かした行を見える位置に出す
    movedRow?.scrollIntoView?.({ block: "nearest" });

    // どの行と入れ替わったかがわかるよう、元の位置から動かして見せる
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    for (const [id, row] of rows.current) {
      const distance =
        (topsBeforeMove.current.get(id) ?? row.offsetTop) - row.offsetTop;
      if (distance !== 0) {
        row.animate?.(
          [{ transform: `translateY(${distance}px)` }, { transform: "none" }],
          { duration: ROW_MOVE_DURATION_MS, easing: "ease-out" },
        );
      }
    }
  }, [moved]);

  const handleSave = () => {
    startTransition(async () => {
      if (await onReorder(ordered.map(({ id }) => id))) {
        onClose();
        addToast({ title: "プリセットを並べ替えました", color: "success" });
      }
    });
  };

  const movedIndex = ordered.findIndex(({ id }) => id === moved?.id);

  return (
    <>
      <ol className={styles.list}>
        {ordered.map((preset, index) => (
          <li
            key={preset.id}
            ref={(row) => {
              if (row) {
                rows.current.set(preset.id, row);
              }
              return () => {
                rows.current.delete(preset.id);
              };
            }}
            className={styles.row}
          >
            <div className={styles.preset}>
              <p className={styles.name}>{preset.name}</p>
              {/* 同じ名前のプリセットも登録できるため、商品で見分けられるようにする */}
              <p className={styles.products}>
                {preset.items
                  .map(({ foodProductName }) => foodProductName)
                  .join("・")}
              </p>
            </div>
            <IconButton
              icon={TbArrowUp}
              aria-label={`「${preset.name}」を上へ`}
              isDisabled={index === 0 || isPending}
              onPress={() => move(index, -1)}
            />
            <IconButton
              icon={TbArrowDown}
              aria-label={`「${preset.name}」を下へ`}
              isDisabled={index === ordered.length - 1 || isPending}
              onPress={() => move(index, 1)}
            />
          </li>
        ))}
      </ol>
      <p role="status" className={styles.srOnly}>
        {movedIndex >= 0
          ? `「${ordered[movedIndex].name}」を${ordered.length}件中${movedIndex + 1}番目に移動しました`
          : null}
      </p>
      <div className={styles.actions}>
        <Button variant="primary" isDisabled={isPending} onPress={handleSave}>
          {isPending ? "保存中..." : "保存する"}
        </Button>
        <Button variant="secondary" onPress={onClose}>
          キャンセル
        </Button>
      </div>
    </>
  );
}
