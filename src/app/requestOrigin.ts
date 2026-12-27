import { headers } from "next/headers";
import { originFromHeaders } from "@/features/shared/requestOrigin";

/** 画面を描いているリクエストの、アクセス先のオリジン（`originFromHeaders`） */
export async function requestOrigin() {
  return originFromHeaders(await headers());
}
