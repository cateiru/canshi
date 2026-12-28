import { useRef, useState, useTransition } from "react";
import { TbArrowsSort, TbPencil } from "react-icons/tb";
import { addToast, Button, IconButtonLink } from "@/components/ui";
import { DeleteRecordButton } from "@/features/shared/DeleteRecordButton";
import { FeedingPresetCard } from "./FeedingPresetCard";
import styles from "./FeedingPresetGroup.module.css";
import type { FeedingPresetView } from "./feedingPresetView";
import { ReorderableFeedingPresets } from "./ReorderableFeedingPresets";

type FeedingPresetGroupProps = {
  /** 1 つの家のプリセット。今の順番 */
  presets: FeedingPresetView[];
  /** プリセットを削除する（`useGraphqlDelete`） */
  onDelete: (id: string) => Promise<boolean>;
  /** 並べ替えた順の ID を保存する（`useGraphqlAction`）。保存できたら true */
  onReorder: (ids: string[]) => Promise<boolean>;
};

/**
 * 1 つの家のプリセットの一覧。「並べ替える」を押すと、カードを動かせるようになり、「完了」でまとめて保存する。
 * 並べ替えているあいだは、押し間違えないよう、編集・削除のボタンを出さない
 */
export function FeedingPresetGroup({
  presets,
  onDelete,
  onReorder,
}: FeedingPresetGroupProps) {
  // 並べ替えている途中の順番。並べ替えていないときは null。途中で一覧が読み直されても、動かしたものは変えない
  const [reordered, setReordered] = useState<FeedingPresetView[] | null>(null);
  // 離したときの描き直しは後回しにされる（dnd-kit が startTransition で包む）。描き直す前に「完了」を押しても、
  // 動かしたものを失わないよう、今の順番はこちらから読む
  const latest = useRef(presets);
  const [isPending, startTransition] = useTransition();

  const reorder = (
    update: (current: FeedingPresetView[]) => FeedingPresetView[],
  ) => {
    latest.current = update(latest.current);
    setReordered(latest.current);
  };

  const finish = () => {
    const next = latest.current;
    if (next.every(({ id }, index) => id === presets[index]?.id)) {
      setReordered(null);
      return;
    }
    startTransition(async () => {
      if (await onReorder(next.map(({ id }) => id))) {
        setReordered(null);
        addToast({ title: "プリセットを並べ替えました", color: "success" });
      }
    });
  };

  return (
    <div className={styles.group}>
      {presets.length > 1 || reordered ? (
        <div className={styles.toolbar}>
          {reordered ? (
            <Button
              variant="ghost"
              isDisabled={isPending}
              onPress={() => setReordered(null)}
            >
              キャンセル
            </Button>
          ) : null}
          {/* 同じボタンのまま文字だけを変え、押した後もフォーカスを残す */}
          <Button
            variant={reordered ? "primary" : "ghost"}
            leftIcon={reordered ? undefined : TbArrowsSort}
            isDisabled={isPending}
            onPress={() => (reordered ? finish() : reorder(() => presets))}
          >
            {reordered ? (isPending ? "保存中..." : "完了") : "並べ替える"}
          </Button>
        </div>
      ) : null}
      {reordered ? (
        <ReorderableFeedingPresets
          presets={reordered}
          onChange={reorder}
          isDisabled={isPending}
        />
      ) : (
        <ul className={styles.list}>
          {presets.map((preset) => (
            <li key={preset.id}>
              <FeedingPresetCard
                preset={preset}
                actions={
                  <>
                    <IconButtonLink
                      href={`/feeding-presets/${preset.id}/edit`}
                      icon={TbPencil}
                      aria-label="編集する"
                      title="編集する"
                    />
                    <DeleteRecordButton
                      action={() => onDelete(preset.id)}
                      title="プリセットの削除"
                      description={`「${preset.name}」を削除しますか？この操作は取り消せません。`}
                      iconOnly
                    />
                  </>
                }
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
