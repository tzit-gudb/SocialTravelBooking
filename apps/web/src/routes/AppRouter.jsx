import React, { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import Typography from "../components/ui/Typography";

// Route-based Code Splitting: tách bundle độc lập cho Auth, Admin Portal & Provider Portal
const AuthPage = lazy(() => import("../features/auth/pages/AuthPage"));
const PlatformUnsupportedPage = lazy(
  () => import("../features/auth/pages/PlatformUnsupportedPage"),
);
const NotFoundPage = lazy(() => import("../features/common/pages/NotFoundPage"));

// Admin Portal chunks
const AdminDashboardPage = lazy(() => import("../features/admin/pages/AdminDashboardPage"));
const AdminProviderKycPage = lazy(() => import("../features/admin/pages/AdminProviderKycPage"));
const AdminServiceModerationPage = lazy(
  () => import("../features/admin/pages/AdminServiceModerationPage"),
);
const AdminUsersPage = lazy(() => import("../features/admin/pages/AdminUsersPage"));
const AdminCouponsPage = lazy(() => import("../features/admin/pages/AdminCouponsPage"));
const AdminSettingsPage = lazy(() => import("../features/admin/pages/AdminSettingsPage"));
const AdminCampaignsPage = lazy(() => import("../features/admin/pages/AdminCampaignsPage"));
const AdminReportsPage = lazy(() => import("../features/admin/pages/AdminReportsPage"));
const AdminBookingsPage = lazy(() => import("../features/admin/pages/AdminBookingsPage"));
const AdminWithdrawalsPage = lazy(() => import("../features/admin/pages/AdminWithdrawalsPage"));

// Provider Portal chunks
const ProviderOnboardingPage = lazy(
  () => import("../features/provider/pages/ProviderOnboardingPage"),
);
const ProviderDashboardPage = lazy(
  () => import("../features/provider/pages/ProviderDashboardPage"),
);
const ProviderBookingsPage = lazy(() => import("../features/provider/pages/ProviderBookingsPage"));
const ProviderQrCheckinPage = lazy(
  () => import("../features/provider/pages/ProviderQrCheckinPage"),
);
const ProviderWalletPage = lazy(() => import("../features/provider/pages/ProviderWalletPage"));
const ProviderReviewsPage = lazy(() => import("../features/provider/pages/ProviderReviewsPage"));
const ProviderProfilePage = lazy(() => import("../features/provider/pages/ProviderProfilePage"));
const ServiceManagementPage = lazy(
  () => import("../features/provider/pages/ServiceManagementPage"),
);
const ProviderCampaignsPage = lazy(
  () => import("../features/provider/pages/ProviderCampaignsPage"),
);
const ServiceAvailabilityPage = lazy(
  () => import("../features/provider/pages/ServiceAvailabilityPage"),
);

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-surface-base flex flex-col items-center justify-center gap-3">
      <Loader2 className="w-7 h-7 text-brand-primary animate-spin" />
      <Typography variant="body-sm" className="text-ink-subtle">
        Đang đồng bộ phiên đăng nhập...
      </Typography>
    </div>
  );
}

/**
 * Bảo vệ Route cho trang Onboarding của Provider:
 * - Nếu chưa đăng nhập -> Chuyển về trang đăng nhập (/auth).
 * - Nếu đã đăng nhập nhưng vai trò không phải provider -> Chuyển sang 404.
 * - Nếu Provider đã được phê duyệt chính thức (status: approved) -> Chuyển thẳng vào dashboard.
 */
function ProviderOnboardingRoute({ children }) {
  const { isAuthenticated, isLoading, user, role } = useAuth();

  if (isLoading) return <LoadingScreen />;

  // 1. Chặn khách chưa đăng nhập xem trang onboarding -> Quay về trang đăng nhập /auth
  if (!isAuthenticated) {
    return <Navigate to="/auth" replace />;
  }

  // 2. Chặn người dùng có vai trò khác không phải provider
  if (role !== "provider") {
    return <Navigate to="/404" replace />;
  }

  // 3. Nếu hồ sơ đã được duyệt chính thức thì không cần vào lại onboarding
  if (user?.provider_profile?.status === "approved") {
    return <Navigate to="/provider/dashboard" replace />;
  }

  return children;
}

/**
 * Bảo vệ Route theo phân quyền (Role-based Guard):
 * - Nếu chưa đăng nhập -> Luôn chuyển về trang đăng nhập (/auth).
 * - Nếu đã đăng nhập nhưng vai trò không nằm trong danh sách được phép -> Chuyển sang trang 404.
 */
function ProtectedRoute({ allowedRoles, allowUnapprovedProvider = false, children }) {
  const { isAuthenticated, isLoading, user, role } = useAuth();

  if (isLoading) return <LoadingScreen />;

  // 1. Chưa đăng nhập -> Chuyển về trang đăng nhập /auth
  if (!isAuthenticated) {
    return <Navigate to="/auth" replace />;
  }

  // 2. Đã đăng nhập nhưng vai trò không nằm trong danh sách được phép -> Chuyển sang 404
  if (allowedRoles && !allowedRoles.includes(role)) {
    return <Navigate to="/404" replace />;
  }

  // 3. Chặn Provider vào Dashboard vận hành nếu chưa hoàn thành onboarding hoặc chưa được duyệt KYC
  if (
    !allowUnapprovedProvider &&
    role === "provider" &&
    (!user?.provider_profile || user?.provider_profile?.status !== "approved")
  ) {
    return <Navigate to="/provider/onboarding" replace />;
  }

  return children;
}

/**
 * Tự động chuyển hướng khỏi trang /auth nếu đã đăng nhập
 */
function GuestRoute({ children }) {
  const { isAuthenticated, isLoading, user, role, getDashboardRouteByRole } = useAuth();

  if (isLoading) return <LoadingScreen />;

  if (isAuthenticated) {
    return <Navigate to={getDashboardRouteByRole(role, user)} replace />;
  }

  return children;
}

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Suspense fallback={<LoadingScreen />}>
        <Routes>
          {/* Trang chủ điều hướng về /auth hoặc bảng điều khiển */}
          <Route
            path="/"
            element={
              <GuestRoute>
                <Navigate to="/auth" replace />
              </GuestRoute>
            }
          />

          {/* Trang Đăng nhập / Đăng ký */}
          <Route
            path="/auth"
            element={
              <GuestRoute>
                <AuthPage />
              </GuestRoute>
            }
          />

          {/* Trang lỗi 404 chuyên biệt */}
          <Route path="/404" element={<NotFoundPage />} />

          {/* Trang thông báo giới hạn nền tảng cho vai trò chưa hỗ trợ trên Web (ví dụ: Tourist) */}
          <Route path="/unsupported" element={<PlatformUnsupportedPage />} />

          {/* Trang Khởi tạo / Thiết lập hồ sơ Nhà cung cấp dịch vụ (Onboarding) - Bảo vệ nghiêm ngặt */}
          <Route
            path="/onboarding"
            element={
              <ProviderOnboardingRoute>
                <ProviderOnboardingPage />
              </ProviderOnboardingRoute>
            }
          />
          <Route
            path="/provider/onboarding"
            element={
              <ProviderOnboardingRoute>
                <ProviderOnboardingPage />
              </ProviderOnboardingRoute>
            }
          />

          {/* Phân hệ Quản trị viên (Admin) - Tách route riêng biệt */}
          {/* 1. Route Tổng quan vận hành */}
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />

          {/* 2. Route riêng biệt: Kiểm duyệt Nhà cung cấp (KYC) */}
          <Route
            path="/admin/providers"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminProviderKycPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/kyc"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminProviderKycPage />
              </ProtectedRoute>
            }
          />

          {/* 3. Kiểm duyệt Dịch vụ du lịch (Task #46) */}
          <Route
            path="/admin/services"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminServiceModerationPage />
              </ProtectedRoute>
            }
          />

          {/* 4. Quản lý Tài khoản Người dùng (Task #52) */}
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminUsersPage />
              </ProtectedRoute>
            }
          />

          {/* 5. Quản lý Mã ưu đãi toàn sàn & Tặng mã (Task #53) */}
          <Route
            path="/admin/coupons"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminCouponsPage />
              </ProtectedRoute>
            }
          />

          {/* 5b. Chương trình khuyến mãi ngày lễ (Task #67) */}
          <Route
            path="/admin/campaigns"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminCampaignsPage />
              </ProtectedRoute>
            }
          />

          {/* 6. Cấu hình Hệ thống: Điểm đến, Danh mục, Loại hình (Task #54) */}
          <Route
            path="/admin/settings"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminSettingsPage />
              </ProtectedRoute>
            }
          />

          {/* 7. Kiểm duyệt Nội dung & Báo cáo Cộng đồng (Task #55) */}
          <Route
            path="/admin/reports"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminReportsPage />
              </ProtectedRoute>
            }
          />

          {/* 8. Giám sát Đơn đặt chỗ & Đối soát Ví (Task #56) */}
          <Route
            path="/admin/bookings"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminBookingsPage />
              </ProtectedRoute>
            }
          />

          {/* 9. Chi trả & Đối soát Rút tiền Nhà cung cấp dịch vụ (Task #30) */}
          <Route
            path="/admin/withdrawals"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminWithdrawalsPage />
              </ProtectedRoute>
            }
          />

          {/* Route mặc định cho /admin -> Chuyển về /admin/dashboard */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <Navigate to="/admin/dashboard" replace />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/*"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <Navigate to="/admin/dashboard" replace />
              </ProtectedRoute>
            }
          />

          {/* Phân hệ Nhà cung cấp dịch vụ (Provider) */}
          {/* 1. Quản lý hồ sơ đối tác kinh doanh / cá nhân (task8) */}
          <Route
            path="/provider/profile"
            element={
              <ProtectedRoute allowedRoles={["provider", "admin"]} allowUnapprovedProvider={true}>
                <ProviderProfilePage />
              </ProtectedRoute>
            }
          />

          {/* 2. Quản lý Tour & Dịch vụ du lịch (task16) */}
          <Route
            path="/provider/services"
            element={
              <ProtectedRoute allowedRoles={["provider", "admin"]}>
                <ServiceManagementPage />
              </ProtectedRoute>
            }
          />

          {/* 2c. Tham gia Chương trình khuyến mãi ngày lễ (Task #68) */}
          <Route
            path="/provider/campaigns"
            element={
              <ProtectedRoute allowedRoles={["provider", "admin"]}>
                <ProviderCampaignsPage />
              </ProtectedRoute>
            }
          />

          {/* 2b. Cấu hình Lịch phục vụ & Bảng giá theo ngày (task17) */}
          <Route
            path="/provider/services/:id/availability"
            element={
              <ProtectedRoute allowedRoles={["provider", "admin"]}>
                <ServiceAvailabilityPage />
              </ProtectedRoute>
            }
          />

          {/* 3. Đơn đặt chỗ của khách (Provider) */}
          <Route
            path="/provider/bookings"
            element={
              <ProtectedRoute allowedRoles={["provider", "admin"]}>
                <ProviderBookingsPage />
              </ProtectedRoute>
            }
          />

          {/* 3b. Đối soát vé QR Check-in (Provider) */}
          <Route
            path="/provider/qr-checkin"
            element={
              <ProtectedRoute allowedRoles={["provider", "admin"]}>
                <ProviderQrCheckinPage />
              </ProtectedRoute>
            }
          />

          {/* 3c. Ví doanh thu & Quyết toán (Provider) */}
          <Route
            path="/provider/wallet"
            element={
              <ProtectedRoute allowedRoles={["provider", "admin"]}>
                <ProviderWalletPage />
              </ProtectedRoute>
            }
          />

          {/* 3d. Quản lý Đánh giá từ du khách (EPIC #31) */}
          <Route
            path="/provider/reviews"
            element={
              <ProtectedRoute allowedRoles={["provider", "admin"]}>
                <ProviderReviewsPage />
              </ProtectedRoute>
            }
          />

          {/* 4. Bảng điều hành tổng quan */}
          <Route
            path="/provider/dashboard"
            element={
              <ProtectedRoute allowedRoles={["provider", "admin"]}>
                <ProviderDashboardPage />
              </ProtectedRoute>
            }
          />

          {/* Điều hướng mặc định cho /provider -> /provider/dashboard */}
          <Route
            path="/provider"
            element={
              <ProtectedRoute allowedRoles={["provider", "admin"]}>
                <Navigate to="/provider/dashboard" replace />
              </ProtectedRoute>
            }
          />

          {/* Fallback các route khác của provider về ProviderDashboardPage */}
          <Route
            path="/provider/*"
            element={
              <ProtectedRoute allowedRoles={["provider", "admin"]}>
                <ProviderDashboardPage />
              </ProtectedRoute>
            }
          />

          {/* Điều hướng không gian Du khách sang trang Unsupported trên Web */}
          <Route path="/tourist/*" element={<Navigate to="/unsupported" replace />} />

          {/* Bất kỳ đường dẫn nào sai hoặc không tồn tại đều hiển thị trang 404 */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
