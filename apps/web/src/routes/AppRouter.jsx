import React, { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import Typography from "../components/ui/Typography";
import AdminLayout from "../features/admin/layouts/AdminLayout";
import ProviderLayout from "../features/provider/layouts/ProviderLayout";

// Route-based Code Splitting: tách bundle độc lập cho từng trang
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
const ProviderMessagesPage = lazy(() => import("../features/provider/pages/ProviderMessagesPage"));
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

function ProviderOnboardingRoute({ children }) {
  const { isAuthenticated, isLoading, user, role } = useAuth();

  if (isLoading) return <LoadingScreen />;
  if (!isAuthenticated) return <Navigate to="/auth" replace />;
  if (role !== "provider") return <Navigate to="/404" replace />;
  if (user?.provider_profile?.status === "approved") {
    return <Navigate to="/provider/dashboard" replace />;
  }

  return children;
}

function ProtectedRoute({ allowedRoles, allowUnapprovedProvider = false, children }) {
  const { isAuthenticated, isLoading, user, role } = useAuth();

  if (isLoading) return <LoadingScreen />;
  if (!isAuthenticated) return <Navigate to="/auth" replace />;
  if (allowedRoles && !allowedRoles.includes(role)) {
    return <Navigate to="/404" replace />;
  }

  if (
    !allowUnapprovedProvider &&
    role === "provider" &&
    (!user?.provider_profile || user?.provider_profile?.status !== "approved")
  ) {
    return <Navigate to="/provider/onboarding" replace />;
  }

  return children;
}

function ApprovedProviderGuard() {
  const { user, role } = useAuth();
  if (
    role === "provider" &&
    (!user?.provider_profile || user?.provider_profile?.status !== "approved")
  ) {
    return <Navigate to="/provider/onboarding" replace />;
  }
  return <Outlet />;
}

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
      <Routes>
        <Route
          path="/"
          element={
            <GuestRoute>
              <Navigate to="/auth" replace />
            </GuestRoute>
          }
        />

        <Route
          path="/auth"
          element={
            <Suspense fallback={<LoadingScreen />}>
              <GuestRoute>
                <AuthPage />
              </GuestRoute>
            </Suspense>
          }
        />

        <Route
          path="/404"
          element={
            <Suspense fallback={<LoadingScreen />}>
              <NotFoundPage />
            </Suspense>
          }
        />

        <Route
          path="/unsupported"
          element={
            <Suspense fallback={<LoadingScreen />}>
              <PlatformUnsupportedPage />
            </Suspense>
          }
        />

        <Route
          path="/onboarding"
          element={
            <Suspense fallback={<LoadingScreen />}>
              <ProviderOnboardingRoute>
                <ProviderOnboardingPage />
              </ProviderOnboardingRoute>
            </Suspense>
          }
        />
        <Route
          path="/provider/onboarding"
          element={
            <Suspense fallback={<LoadingScreen />}>
              <ProviderOnboardingRoute>
                <ProviderOnboardingPage />
              </ProviderOnboardingRoute>
            </Suspense>
          }
        />

        {/* Phân hệ Quản trị viên (Admin) — Persistent Layout Route giữ nguyên Sidebar & Echo */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboardPage />} />
          <Route path="providers" element={<AdminProviderKycPage />} />
          <Route path="kyc" element={<AdminProviderKycPage />} />
          <Route path="services" element={<AdminServiceModerationPage />} />
          <Route path="users" element={<AdminUsersPage />} />
          <Route path="coupons" element={<AdminCouponsPage />} />
          <Route path="campaigns" element={<AdminCampaignsPage />} />
          <Route path="settings" element={<AdminSettingsPage />} />
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="bookings" element={<AdminBookingsPage />} />
          <Route path="withdrawals" element={<AdminWithdrawalsPage />} />
          <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
        </Route>

        {/* Phân hệ Nhà cung cấp (Provider) — Persistent Layout Route giữ nguyên Sidebar & Echo */}
        <Route
          path="/provider"
          element={
            <ProtectedRoute allowedRoles={["provider", "admin"]} allowUnapprovedProvider={true}>
              <ProviderLayout />
            </ProtectedRoute>
          }
        >
          <Route path="profile" element={<ProviderProfilePage />} />
          <Route element={<ApprovedProviderGuard />}>
            <Route index element={<Navigate to="/provider/dashboard" replace />} />
            <Route path="dashboard" element={<ProviderDashboardPage />} />
            <Route path="services" element={<ServiceManagementPage />} />
            <Route path="services/:id/availability" element={<ServiceAvailabilityPage />} />
            <Route path="campaigns" element={<ProviderCampaignsPage />} />
            <Route path="bookings" element={<ProviderBookingsPage />} />
            <Route path="qr-checkin" element={<ProviderQrCheckinPage />} />
            <Route path="wallet" element={<ProviderWalletPage />} />
            <Route path="reviews" element={<ProviderReviewsPage />} />
            <Route path="messages" element={<ProviderMessagesPage />} />
            <Route path="*" element={<Navigate to="/provider/dashboard" replace />} />
          </Route>
        </Route>

        <Route path="/tourist/*" element={<Navigate to="/unsupported" replace />} />
        <Route
          path="*"
          element={
            <Suspense fallback={<LoadingScreen />}>
              <NotFoundPage />
            </Suspense>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
