import { CatPageScope } from "@/features/cats/presentation/CatPageScope";

type CatLayoutProps = {
  children: React.ReactNode;
  params: Promise<{ catId: string }>;
};

export default async function CatLayout({ children, params }: CatLayoutProps) {
  const { catId } = await params;
  return (
    <CatPageScope key={catId} catId={catId}>
      {children}
    </CatPageScope>
  );
}
