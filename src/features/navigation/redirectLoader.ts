import { replace } from "react-router";

/**
 * なくしたページの古い URL（ブックマークなど）を開いたときに、代わりのページへ移す `clientLoader`。
 * 古い URL は履歴に残さない
 */
export function redirectLoader(href: string) {
  return () => replace(href);
}
