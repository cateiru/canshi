import { MINIMUM_APP_VERSIONS } from "@/features/auth/domain/appVersion";

/**
 * スマホアプリが、起動したときに読む、対応する最低の版。ログインする前にも使えるよう、ログインを求めない。
 * 公開したアプリが読み続けるため、応答の形を変えない（足すだけにする）
 */
export function GET() {
  return Response.json(
    { minimumVersion: MINIMUM_APP_VERSIONS },
    // 上げたときに早く伝わるよう、短くする
    { headers: { "Cache-Control": "public, max-age=300" } },
  );
}
