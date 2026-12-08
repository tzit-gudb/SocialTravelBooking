import { QueryClient } from "@tanstack/react-query";

/**
 * QueryClient dùng chung toàn Web Portal (Admin & Provider):
 * - staleTime 30s: tránh gọi lặp API khi chuyển qua lại giữa các tab/trang
 * - gcTime 5 phút: giữ dữ liệu trong bộ nhớ để mở lại trang gần như tức thì
 * - refetchOnWindowFocus: tắt tự gọi lại liên tục khi chuyển cửa sổ (đã có Realtime Reverb)
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000,
      gcTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
    mutations: {
      retry: 0,
    },
  },
});

export const queryKeys = {
  adminDashboard: (params = {}) => ["admin", "dashboard", params],
  adminDashboardChart: (params = {}) => ["admin", "dashboard", "chart", params],
  adminUsers: (params = {}) => ["admin", "users", params],
  adminBookings: (params = {}) => ["admin", "bookings", params],
  adminKyc: (params = {}) => ["admin", "kyc", params],
  adminServices: (params = {}) => ["admin", "services", params],
  adminReports: (params = {}) => ["admin", "reports", params],
  adminWithdrawals: (params = {}) => ["admin", "withdrawals", params],
  providerBookings: (params = {}) => ["provider", "bookings", params],
  providerServices: (params = {}) => ["provider", "services", params],
  providerWallet: () => ["provider", "wallet"],
  providerReviews: (params = {}) => ["provider", "reviews", params],
};

export default queryClient;
