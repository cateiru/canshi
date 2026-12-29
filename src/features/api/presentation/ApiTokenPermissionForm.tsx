import { type FormEvent, startTransition, useActionState } from "react";
import { TbCheck } from "react-icons/tb";
import { Alert, addToast, Button } from "@/components/ui";
import { toGraphqlFormErrors } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { ApiTokenPermissionField } from "./ApiTokenPermissionField";
import styles from "./ApiTokenPermissionForm.module.css";

type FormState = { formError?: string };

type ApiTokenPermissionFormProps = {
  canWrite: boolean;
  /** 選んだ権限を GraphQL で保存する */
  save: (canWrite: boolean) => Promise<unknown>;
};

const initialState: FormState = {};

/** 発行した API トークンの権限を変えるフォーム */
export function ApiTokenPermissionForm({
  canWrite,
  save,
}: ApiTokenPermissionFormProps) {
  const [state, formAction, isPending] = useActionState(
    async (_state: FormState, formData: FormData): Promise<FormState> => {
      try {
        await save(formData.get("canWrite") === "on");
      } catch (error) {
        return toGraphqlFormErrors(error);
      }
      addToast({ title: "権限を保存しました", color: "success" });
      return {};
    },
    initialState,
  );

  // `<form action>` で送ると、送信後の reset で、保存したチェックが戻って見える（`PermissionsForm` と同じ、Issue #527）
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => {
      formAction(formData);
    });
  };

  return (
    <form onSubmit={handleSubmit} className={styles.form}>
      <ApiTokenPermissionField defaultCanWrite={canWrite} />
      {state.formError ? <Alert color="error">{state.formError}</Alert> : null}
      <div className={styles.actions}>
        <Button
          type="submit"
          variant="primary"
          isDisabled={isPending}
          leftIcon={TbCheck}
        >
          {isPending ? "保存中..." : "保存する"}
        </Button>
      </div>
    </form>
  );
}
