import { useId } from "react";
import { Checkbox } from "@/components/ui";
import styles from "./ApiTokenPermissionField.module.css";

/**
 * API トークンの権限を選ぶ欄。選べるのは「書く」（`canWrite`）だけで、「読む」はいつでもできることを、
 * 外せないチェックボックスで伝える
 */
export function ApiTokenPermissionField({
  defaultCanWrite = false,
}: {
  defaultCanWrite?: boolean;
}) {
  const id = useId();
  return (
    <ul className={styles.permissions}>
      <li>
        <Checkbox isSelected isDisabled aria-describedby={`${id}-read`}>
          読む
        </Checkbox>
        <p id={`${id}-read`} className={styles.description}>
          あなたが参加しているすべての家の、ねこ・記録・ごはん商品などを読めます。この権限は外せません。
        </p>
      </li>
      <li>
        <Checkbox
          name="canWrite"
          defaultSelected={defaultCanWrite}
          aria-describedby={`${id}-write`}
        >
          書く
        </Checkbox>
        <p id={`${id}-write`} className={styles.description}>
          ねこ・記録・ごはん商品などを追加・編集できます。ねこ・記録・家の削除と、家のメンバーの管理はできません。
        </p>
      </li>
    </ul>
  );
}
