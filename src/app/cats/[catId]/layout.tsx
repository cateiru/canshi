import { Outlet } from "react-router";
import { CatPageScope } from "@/features/cats/presentation/CatPageScope";

type CatLayoutProps = {
  params: { catId: string };
};

export default function CatLayout({ params: { catId } }: CatLayoutProps) {
  return (
    <CatPageScope key={catId} catId={catId}>
      <Outlet />
    </CatPageScope>
  );
}
