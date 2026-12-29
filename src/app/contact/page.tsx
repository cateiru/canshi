import { CATALOG_REQUEST_CONTACT_PARAM } from "@/domain/catalog-food-products/catalogRequest";
import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";
import { InquiriesPage } from "@/presentation/inquiries/InquiriesPage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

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
