import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import {
  type FormEvent,
  startTransition,
  useActionState,
  useState,
} from "react";
import { TbLock, TbPlus } from "react-icons/tb";
import { Alert, Button, FormField, Select } from "@/components/ui";
import {
  API_TOKEN_EXPIRATIONS,
  type ApiTokenExpiration,
  DEFAULT_API_TOKEN_EXPIRATION,
} from "@/domain/api/apiToken";
import { API_TOKEN_EXPIRATION_LABEL } from "@/domain/api/labels";
import { useNavigateAfterSubmit } from "@/presentation/navigation/useNavigateAfterSubmit";
import { Surface } from "@/presentation/shared/Surface";
import styles from "./ApiTokenForm.module.css";
import { ApiTokenPermissionField } from "./ApiTokenPermissionField";
import { IssuedApiTokenModal } from "./IssuedApiTokenModal";
import type { ApiTokenFormState } from "./issueApiToken";
import { API_TOKENS_PATH } from "./paths";

type ApiTokenFormProps = {
  action: (formData: FormData) => Promise<ApiTokenFormState>;
};

const initialState: ApiTokenFormState = {};

/**
 * API トークンを発行するフォーム。発行したトークンはダイアログに表示し、閉じるとトークンの一覧へ移る
 */
export function ApiTokenForm({ action }: ApiTokenFormProps) {
  const [state, formAction, isPending] = useActionState(
    (_state: ApiTokenFormState, formData: FormData) => action(formData),
    initialState,
  );
  const [expiration, setExpiration] = useState<ApiTokenExpiration>(
    DEFAULT_API_TOKEN_EXPIRATION,
  );
  const navigate = useNavigateAfterSubmit();

  // `<form action>` で送ると、送信後の reset で「書く」のチェックが戻る。入力の間違いを
  // 直すときに選び直さずに済むよう、action を自分で呼ぶ（`PermissionsForm` と同じ、Issue #527）
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => {
      formAction(formData);
    });
  };

  return (
    <>
      <form onSubmit={handleSubmit} className={styles.form}>
        {state.formError ? (
          <Alert color="error">{state.formError}</Alert>
        ) : null}
        <Surface gap="md">
          <FormField
            name="name"
            label="トークンの名前"
            placeholder="体重計との連携"
            description="何に使うトークンかを見分けるための名前です。このトークンで追加・編集した記録の履歴にも表示します。"
            errorMessage={state.fieldErrors?.name?.[0]}
            autoComplete="off"
            isRequired
          />
          <Select
            name="expiration"
            label="有効期限"
            options={API_TOKEN_EXPIRATIONS.map((value) => ({
              value,
              label: API_TOKEN_EXPIRATION_LABEL[value],
            }))}
            selectedKey={expiration}
            onSelectionChange={(key) =>
              setExpiration(key as ApiTokenExpiration)
            }
            errorMessage={state.fieldErrors?.expiration?.[0]}
          />
          {expiration === "none" ? (
            <Alert color="warning">
              期限なしのトークンは、削除するまで使い続けられます。トークンが漏れると、気づかないうちに使われ続けるおそれがあるため、できるだけ期限を設定してください。
            </Alert>
          ) : null}
        </Surface>
        <Surface
          title="権限"
          titleId="api-token-permissions"
          titleSize="lg"
          icon={<ScaledIcon icon={TbLock} aria-hidden="true" size={20} />}
          gap="sm"
        >
          <p className={styles.note}>
            このトークンでできることを選びます。あとから変更できます。
          </p>
          <ApiTokenPermissionField />
        </Surface>
        <div className={styles.footer}>
          <Button
            type="submit"
            variant="primary"
            leftIcon={TbPlus}
            isDisabled={isPending || state.issued !== undefined}
          >
            {isPending ? "発行中..." : "トークンを発行する"}
          </Button>
        </div>
      </form>
      {state.issued ? (
        <IssuedApiTokenModal
          token={state.issued.token}
          expiresAt={
            state.issued.expiresAt ? new Date(state.issued.expiresAt) : null
          }
          onClose={() => navigate(API_TOKENS_PATH)}
        />
      ) : null}
    </>
  );
}
