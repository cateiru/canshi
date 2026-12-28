import { CATALOG_REQUEST_CONTACT_PARAM } from "@/features/catalog-food-products/domain/catalogRequest";
import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { InquiriesPage } from "@/features/inquiries/presentation/InquiriesPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "お問い合わせ" });

export default function Page() {
  const params = useSearchParamsRecord();
  return (
    <InquiriesPage
      catalogRequestParam={params[CATALOG_REQUEST_CONTACT_PARAM]}
      page={parseCursorPage(params)}
    />
  );
}
