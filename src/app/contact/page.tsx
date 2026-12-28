import type { Metadata } from "next";
import { CATALOG_REQUEST_CONTACT_PARAM } from "@/features/catalog-food-products/domain/catalogRequest";
import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { InquiriesPage } from "@/features/inquiries/presentation/InquiriesPage";

export const metadata: Metadata = { title: "お問い合わせ" };

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Page({ searchParams }: PageProps) {
  const params = await searchParams;
  return (
    <InquiriesPage
      catalogRequestParam={params[CATALOG_REQUEST_CONTACT_PARAM]}
      page={parseCursorPage(params)}
    />
  );
}
