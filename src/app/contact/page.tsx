import { CATALOG_REQUEST_CONTACT_PARAM } from "@/domain/catalog-food-products/catalogRequest";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";
import { InquiriesPage } from "@/presentation/inquiries/InquiriesPage";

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
