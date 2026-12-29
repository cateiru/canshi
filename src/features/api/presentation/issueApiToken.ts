import type { ApiTokenExpiration } from "@/domain/api/apiToken";
import {
  type ApiTokenFormFieldErrors,
  apiTokenFormSchema,
} from "@/domain/api/schema";
import {
  type GraphqlFormState,
  toGraphqlFormErrors,
} from "@/features/graphql/presentation/client/useGraphqlMutation";
import type { ApiTokenExpiration as ApiTokenExpirationEnum } from "./apiTokens.generated";

/** GraphQL の enum の名前は数字から始められないため、フォームの値と別の名前にしてある */
const EXPIRATION_ENUM = {
  "1d": "ONE_DAY",
  "7d": "SEVEN_DAYS",
  "30d": "THIRTY_DAYS",
  "90d": "NINETY_DAYS",
  none: "NEVER",
} as const satisfies Record<ApiTokenExpiration, ApiTokenExpirationEnum>;

/** 発行したトークン。サーバーにはハッシュしか残らないため、画面に出せるのは発行したときだけ */
export type IssuedApiToken = { token: string; expiresAt: string | null };

export type ApiTokenFormState = Pick<
  GraphqlFormState<ApiTokenFormFieldErrors>,
  "fieldErrors" | "formError"
> & { issued?: IssuedApiToken };

/** フォームの値を確かめて、API トークンを発行する */
export async function issueApiToken(
  formData: FormData,
  create: (input: {
    name: string;
    expiration: ApiTokenExpirationEnum;
    canWrite: boolean;
  }) => Promise<IssuedApiToken>,
): Promise<ApiTokenFormState> {
  const parsed = apiTokenFormSchema.safeParse({
    name: formData.get("name") ?? undefined,
    expiration: formData.get("expiration") ?? undefined,
    canWrite: formData.get("canWrite"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  const { name, expiration, canWrite } = parsed.data;
  try {
    return {
      issued: await create({
        name,
        expiration: EXPIRATION_ENUM[expiration],
        canWrite,
      }),
    };
  } catch (error) {
    return toGraphqlFormErrors(error);
  }
}
