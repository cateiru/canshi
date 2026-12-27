"use server";

import { redirect } from "next/navigation";
import { requireWritableCatAccess } from "@/features/auth/presentation/session";
import { userActor } from "@/features/shared/recordActor";
import { deleteFeedingRecord } from "../application/mutations";

export async function deleteFeedingRecordAction(
  catId: string,
  id: string,
): Promise<void> {
  const { user } = await requireWritableCatAccess(catId);
  await deleteFeedingRecord(catId, id, userActor(user));
  redirect(`/cats/${catId}/feeding-records`, "replace");
}
