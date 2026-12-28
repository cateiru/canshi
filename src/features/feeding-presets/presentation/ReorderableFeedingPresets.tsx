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
import { useLayoutEffect, useRef, useState } from "react";
import {
  TbCaretDownFilled,
  TbCaretUpFilled,
  TbGripVertical,
} from "react-icons/tb";
import { IconButton } from "@/components/ui";
import { FeedingPresetCard } from "./FeedingPresetCard";
import type { FeedingPresetView } from "./feedingPresetView";
import styles from "./ReorderableFeedingPresets.module.css";

type DragEvent = {
  operation: Pick<DragDropManager["dragOperation"], "source">;
};

/** 読み上げに使う、つかんでいるプリセットの名前と、今の順番 */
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

/** `from` 番目のものを `to` 番目へ動かす */
function move<T>(items: T[], from: number, to: number): T[] {
  return items.toSpliced(from, 1).toSpliced(to, 0, items[from]);
}

type ReorderableFeedingPresetsProps = {
  presets: FeedingPresetView[];
  /** 今の順番を受け取って、並べ替えた後の順番を返す関数を受け取る */
  onChange: (
    update: (presets: FeedingPresetView[]) => FeedingPresetView[],
  ) => void;
  isDisabled: boolean;
};

/**
 * プリセットのカードを並べ替える一覧。持ち手をつかんで（またはキーボードで）動かすほか、つかんで動かすのが
 * 難しい人のために、上下のボタンでも 1 つずつ動かせる
 */
export function ReorderableFeedingPresets({
  presets,
  onChange,
  isDisabled,
}: ReorderableFeedingPresetsProps) {
  // ボタンで動かしたもの。つかんで動かしたときは dnd-kit が読み上げる
  const [movedId, setMovedId] = useState<string | null>(null);
  const movedIndex = presets.findIndex(({ id }) => id === movedId);

  return (
    <DragDropProvider
      sensors={SENSORS}
      modifiers={[RestrictToVerticalAxis]}
      plugins={(defaults) => [...defaults, ACCESSIBILITY]}
      onDragEnd={({ canceled, operation: { source } }) => {
        if (!canceled && isSortable(source)) {
          const { initialIndex, index } = source;
          setMovedId(null);
          onChange((current) => move(current, initialIndex, index));
        }
      }}
    >
      <ul className={styles.list}>
        {presets.map((preset, index) => (
          <SortablePreset
            key={preset.id}
            preset={preset}
            index={index}
            isLast={index === presets.length - 1}
            isDisabled={isDisabled}
            onMove={(offset) => {
              setMovedId(preset.id);
              onChange((current) => {
                const from = current.findIndex(({ id }) => id === preset.id);
                return move(current, from, from + offset);
              });
            }}
          />
        ))}
      </ul>
      <p role="status" className={styles.srOnly}>
        {movedIndex >= 0
          ? `「${presets[movedIndex].name}」を${movedIndex + 1}番目に動かしました`
          : ""}
      </p>
    </DragDropProvider>
  );
}

function SortablePreset({
  preset,
  index,
  isLast,
  isDisabled,
  onMove,
}: {
  preset: FeedingPresetView;
  index: number;
  isLast: boolean;
  isDisabled: boolean;
  /** 上（-1）か下（1）へ 1 つ動かす */
  onMove: (offset: -1 | 1) => void;
}) {
  const { ref, handleRef, isDragging } = useSortable({
    id: preset.id,
    index,
    data: { name: preset.name },
    disabled: isDisabled,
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
    // フォーカスが外れていなければ focus ではスクロールしないため、カードを見える位置に出す
    button.current?.closest("li")?.scrollIntoView?.({ block: "nearest" });
  }, [index]);

  const press = (offset: -1 | 1) => {
    pressedOffset.current = offset;
    onMove(offset);
  };

  return (
    <li ref={ref}>
      <FeedingPresetCard
        preset={preset}
        isDragging={isDragging}
        controls={
          <>
            <IconButton
              ref={upRef}
              icon={TbCaretUpFilled}
              aria-label={`「${preset.name}」を上へ`}
              isDisabled={isDisabled || index === 0}
              onPress={() => press(-1)}
            />
            <button
              ref={handleRef}
              type="button"
              className={styles.handle}
              aria-label={`「${preset.name}」を並べ替える`}
              aria-roledescription="持ち手"
            >
              <ScaledIcon icon={TbGripVertical} aria-hidden="true" size={24} />
            </button>
            <IconButton
              ref={downRef}
              icon={TbCaretDownFilled}
              aria-label={`「${preset.name}」を下へ`}
              isDisabled={isDisabled || isLast}
              onPress={() => press(1)}
            />
          </>
        }
      />
    </li>
  );
}
