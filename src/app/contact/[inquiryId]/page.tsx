import { InquiryPage } from "@/features/inquiries/presentation/InquiryPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "お問い合わせ" });

type PageProps = { params: { inquiryId: string } };

export default function Page({ params }: PageProps) {
  const { inquiryId } = params;
  return <InquiryPage key={inquiryId} id={inquiryId} />;
}
