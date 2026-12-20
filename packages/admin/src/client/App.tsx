import { Route, Routes } from "react-router";
import { Layout } from "./components/Layout";
import { AiConnectionsPage } from "./pages/AiConnectionsPage";
import { AnnouncementDetailPage } from "./pages/AnnouncementDetailPage";
import { AnnouncementNewPage } from "./pages/AnnouncementNewPage";
import { AnnouncementsPage } from "./pages/AnnouncementsPage";
import { CatalogFoodProductEditPage } from "./pages/CatalogFoodProductEditPage";
import { CatalogFoodProductNewPage } from "./pages/CatalogFoodProductNewPage";
import { CatalogFoodProductsPage } from "./pages/CatalogFoodProductsPage";
import { HouseholdDetailPage } from "./pages/HouseholdDetailPage";
import { HouseholdsPage } from "./pages/HouseholdsPage";
import { InquiriesPage } from "./pages/InquiriesPage";
import { InquiryDetailPage } from "./pages/InquiryDetailPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { OverviewPage } from "./pages/OverviewPage";
import { UserDetailPage } from "./pages/UserDetailPage";
import { UsersPage } from "./pages/UsersPage";

/**
 * 管理画面のページ。書き込みの結果は、移動先の URL のクエリ（`?roleChange=updated&user=…` など）で
 * 表示する（同じ URL を開けば結果の表示を再現でき、VRT でも書き込まずに撮れる）
 */
export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<OverviewPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="users/:userId" element={<UserDetailPage />} />
        <Route path="households" element={<HouseholdsPage />} />
        <Route
          path="households/:householdId"
          element={<HouseholdDetailPage />}
        />
        <Route path="food-products" element={<CatalogFoodProductsPage />} />
        <Route
          path="food-products/new"
          element={<CatalogFoodProductNewPage />}
        />
        <Route
          path="food-products/:productId/edit"
          element={<CatalogFoodProductEditPage />}
        />
        <Route path="inquiries" element={<InquiriesPage />} />
        <Route path="inquiries/:inquiryId" element={<InquiryDetailPage />} />
        <Route path="announcements" element={<AnnouncementsPage />} />
        <Route path="announcements/new" element={<AnnouncementNewPage />} />
        <Route
          path="announcements/:announcementId"
          element={<AnnouncementDetailPage />}
        />
        <Route path="ai-connections" element={<AiConnectionsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
