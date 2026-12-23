import { redirect } from "next/navigation";
import { listCurrentUserCats } from "@/features/auth/presentation/session";

export const dynamic = "force-dynamic";

/** トップはねこ一覧。ねこが 1 匹だけなら、一覧を経由せずにそのねこの詳細を開く */
export default async function RootPage() {
  const catList = await listCurrentUserCats();

  if (catList.length === 1) {
    redirect(`/cats/${catList[0].id}`);
  }

  redirect("/cats");
}
