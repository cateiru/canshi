/**
 * 送信に成功したときに遷移先を返す処理の結果。作成・編集ページが履歴に残らないよう、
 * 遷移は `useNavigateAfterSubmit` で行う
 */
export type SubmitRedirect = {
  redirectTo?: string;
};
