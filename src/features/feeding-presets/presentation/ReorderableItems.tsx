import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { RestrictToVerticalAxis } from "@dnd-kit/abstract/modifiers";
import {
  Accessibility,
  type DragDropManager,
  KeyboardSensor,
  PointerSensor,
} from "@dnd-kit/dom";
import { DragDropProvider } from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  TbCaretDownFilled,
  TbCaretUpFilled,
  TbGripVertical,
} from "react-icons/tb";
import { IconButton } from "@/components/ui";
import { FeedingItemSlot } from "@/features/feeding-records/presentation/FeedingItemList";
import styles from "./ReorderableItems.module.css";

type DragEvent = {
  operation: Pick<DragDropManager["dragOperation"], "source">;
};

/** 読み上げに使う、つかんでいるものの名前と、今の順番 */
function describeSource({ operation: { source } }: DragEvent) {
  return {
    name: `「${source?.data.name}」`,
    position: isSortable(source) ? `${source.index + 1}番目` : "",
  };
}

const SENSORS = [
  // 持ち手だけでつかむため、長押しを待たずに動かし始める（既定では、タッチは 250ms の長押しが要る）
  PointerSensor.configure({ activationConstraints: () => undefined }),
  KeyboardSensor,
];

const ACCESSIBILITY = Accessibility.configure({
  screenReaderInstructions: {
    draggable:
      "スペースキーでつかみ、上下の矢印キーで動かし、もう一度スペースキーで置きます。エスケープキーで元に戻します。",
  },
  announcements: {
    dragstart: (event: DragEvent) =>
      `${describeSource(event).name}をつかみました`,
    dragover: (event: DragEvent) => {
      const { name, position } = describeSource(event);
      return `${name}を${position}に動かしました`;
    },
    dragend: (event: DragEvent & { canceled: boolean }) => {
      const { name, position } = describeSource(event);
      return event.canceled
        ? `${name}を元の順番に戻しました`
        : `${name}を${position}に置きました`;
    },
  },
});

type ItemOptions = {
  /** 持ち手と上下のボタン。1 つしかなく、並べ替えられないときは null */
  controls: ReactNode;
  isDragging: boolean;
};

type ReorderableItemsProps<T> = {
  items: T[];
  /** 読み上げとボタンの名前に使う、`index` 番目のものの名前 */
  getName: (item: T, index: number) => string;
  /** `from` 番目のものを `to` 番目へ動かす */
  onMove: (from: number, to: number) => void;
  /** 1 つ分のカードを描く。`controls` は、その左に置く */
  children: (item: T, index: number, options: ItemOptions) => ReactNode;
};

/**
 * 縦に並んだ商品のカードを並べ替える。`FeedingItemList` の直下に置く。持ち手をつかんで（またはキーボードで）
 * 動かすほか、つかんで動かすのが難しい人のために、上下のボタンでも 1 つずつ動かせる
 */
export function ReorderableItems<T extends { key: string; isAdded?: boolean }>({
  items,
  getName,
  onMove,
  children,
}: ReorderableItemsProps<T>) {
  // ボタンで動かしたもの。つかんで動かしたときは dnd-kit が読み上げる
  const [movedKey, setMovedKey] = useState<string | null>(null);
  const movedIndex = items.findIndex(({ key }) => key === movedKey);

  return (
    <DragDropProvider
      sensors={SENSORS}
      modifiers={[RestrictToVerticalAxis]}
      plugins={(defaults) => [...defaults, ACCESSIBILITY]}
      onDragEnd={({ canceled, operation: { source } }) => {
        if (!canceled && isSortable(source)) {
          const { initialIndex, index } = source;
          // dnd-kit はここでの状態の更新を startTransition で包み、描き直しを後回しにする。
          // 離した直後に保存しても動かした順番になるよう、すぐに描き直す
          flushSync(() => {
            setMovedKey(null);
            onMove(initialIndex, index);
          });
        }
      }}
    >
      {items.map((item, index) => (
        <ReorderableItem
          key={item.key}
          id={item.key}
          name={getName(item, index)}
          index={index}
          count={items.length}
          isAdded={item.isAdded}
          onMove={(offset) => {
            setMovedKey(item.key);
            onMove(index, index + offset);
          }}
        >
          {(options) => children(item, index, options)}
        </ReorderableItem>
      ))}
      <p role="status" className={styles.srOnly}>
        {movedIndex >= 0
          ? `「${getName(items[movedIndex], movedIndex)}」を${movedIndex + 1}番目に動かしました`
          : ""}
      </p>
    </DragDropProvider>
  );
}

function ReorderableItem({
  id,
  name,
  index,
  count,
  isAdded,
  onMove,
  children,
}: {
  id: string;
  name: string;
  index: number;
  count: number;
  isAdded?: boolean;
  /** 上（-1）か下（1）へ 1 つ動かす */
  onMove: (offset: -1 | 1) => void;
  children: (options: ItemOptions) => ReactNode;
}) {
  const { ref, handleRef, isDragging } = useSortable({
    id,
    index,
    data: { name },
    // ボタンで動かしたときも、つかんで動かしたときと同じように動かして見せる
    transition: { idle: true },
  });
  const upRef = useRef<HTMLButtonElement>(null);
  const downRef = useRef<HTMLButtonElement>(null);
  const pressedOffset = useRef<-1 | 1 | null>(null);

  // 並びが変わるとフォーカスが外れるため、続けて押せるように戻す。端まで動いて押せなくなったら、反対向きのボタンに移す
  // biome-ignore lint/correctness/useExhaustiveDependencies: 順番が変わったときにだけ動かす
  useLayoutEffect(() => {
    if (!pressedOffset.current) {
      return;
    }
    const [pressed, opposite] =
      pressedOffset.current === -1 ? [upRef, downRef] : [downRef, upRef];
    pressedOffset.current = null;
    const button = pressed.current?.disabled ? opposite : pressed;
    button.current?.focus();
    // フォーカスが外れていなければ focus ではスクロールしないため、見える位置に出す
    button.current?.scrollIntoView?.({ block: "nearest" });
  }, [index]);

  const press = (offset: -1 | 1) => {
    pressedOffset.current = offset;
    onMove(offset);
  };

  const isReorderable = count > 1;

  return (
    // 持ち手がないときに ref を渡すと、dnd-kit がカード全体をボタンとして読み上げさせるため、渡さない
    <FeedingItemSlot ref={isReorderable ? ref : undefined} isAdded={isAdded}>
      {children({
        isDragging,
        controls: isReorderable ? (
          <div className={styles.controls}>
            <IconButton
              ref={upRef}
              icon={TbCaretUpFilled}
              aria-label={`「${name}」を上へ`}
              isDisabled={index === 0}
              onPress={() => press(-1)}
            />
            <button
              ref={handleRef}
              type="button"
              className={styles.handle}
              aria-label={`「${name}」を並べ替える`}
              aria-roledescription="持ち手"
            >
              <ScaledIcon icon={TbGripVertical} aria-hidden="true" size={24} />
            </button>
            <IconButton
              ref={downRef}
              icon={TbCaretDownFilled}
              aria-label={`「${name}」を下へ`}
              isDisabled={index === count - 1}
              onPress={() => press(1)}
            />
          </div>
        ) : null,
      })}
    </FeedingItemSlot>
  );
}
