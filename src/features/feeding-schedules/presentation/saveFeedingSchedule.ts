import {
  type FeedingScheduleFormInput,
  type FeedingScheduleNotifyFormInput,
  feedingScheduleFormSchema,
  feedingScheduleNotifyFormSchema,
} from "@/domain/feeding-schedules/schema";
import {
  type GraphqlFormState,
  toGraphqlFormErrors,
} from "@/features/graphql/presentation/client/useGraphqlMutation";

/** ごはんの時間のフォームの状態。保存した後も同じ画面にとどまるため、移る先は持たない */
export type FeedingScheduleFormState = Pick<
  GraphqlFormState,
  "fieldErrors" | "formError"
> & {
  /** 保存に成功したときに、トーストで知らせるメッセージ */
  message?: string;
};

/** 選んだ時刻と通知の設定を確かめて、家にごはんの時間を追加する */
export async function addFeedingSchedule(
  formData: FormData,
  add: (input: FeedingScheduleFormInput) => Promise<unknown>,
): Promise<FeedingScheduleFormState> {
  const parsed = feedingScheduleFormSchema.safeParse({
    time: formData.get("time"),
    ...readNotifyValues(formData),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  return submit(() => add(parsed.data), `${parsed.data.time}を追加しました`);
}

/** ごはんの時間の通知の設定を保存する */
export async function saveFeedingScheduleNotify(
  formData: FormData,
  save: (input: FeedingScheduleNotifyFormInput) => Promise<unknown>,
): Promise<FeedingScheduleFormState> {
  const { data, error } = feedingScheduleNotifyFormSchema.safeParse(
    readNotifyValues(formData),
  );
  return error
    ? { fieldErrors: error.flatten().fieldErrors }
    : submit(() => save(data), "お知らせの設定を保存しました");
}

function readNotifyValues(formData: FormData) {
  return {
    notifyAtTime: formData.get("notifyAtTime"),
    remindIfNotRecorded: formData.get("remindIfNotRecorded"),
  };
}

async function submit(
  save: () => Promise<unknown>,
  message: string,
): Promise<FeedingScheduleFormState> {
  try {
    await save();
    return { message };
  } catch (error) {
    // 同じ時刻がすでにあるときなど、時刻のエラーもフォームの上に出す
    return toGraphqlFormErrors(error, { hiddenFields: ["time"] });
  }
}
