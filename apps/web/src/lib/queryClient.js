import { QueryClient } from "@tanstack/react-query";

/**
 * QueryClient dùng chung toàn Web Portal (Admin & Provider):
 * - staleTime 45s: chuyển qua lại giữa các tab/trang gần như tức thì không gọi lặp API
 * - gcTime 10 phút: giữ dữ liệu trong bộ nhớ để giữ mượt trải nghiệm SPA
 * - refetchOnWindowFocus: tắt gọi thừa khi chuyển cửa sổ (đã có Realtime Reverb)
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 45 * 1000,
      gcTime: 10 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
    mutations: {
      retry: 0,
    },
  },
});

export const queryKeys = {
  adminBadges: () => ["admin", "badges"],
  adminDashboard: (params = {}) => ["admin", "dashboard", params],
  adminDashboardChart: (params = {}) => ["admin", "dashboard", "chart", params],
  adminUsers: (params = {}) => ["admin", "users", params],
  adminBookings: (params = {}) => ["admin", "bookings", params],
  adminKyc: (params = {}) => ["admin", "kyc", params],
  adminServices: (params = {}) => ["admin", "services", params],
  adminReports: (params = {}) => ["admin", "reports", params],
  adminWithdrawals: (params = {}) => ["admin", "withdrawals", params],
  adminCoupons: (params = {}) => ["admin", "coupons", params],
  adminCampaigns: (params = {}) => ["admin", "campaigns", params],
  adminSettings: (tab = "locations", params = {}) => ["admin", "settings", tab, params],

  providerBadges: () => ["provider", "badges"],
  providerDashboard: (params = {}) => ["provider", "dashboard", params],
  providerDashboardChart: (params = {}) => ["provider", "dashboard", "chart", params],
  providerBookings: (params = {}) => ["provider", "bookings", params],
  providerServices: (params = {}) => ["provider", "services", params],
  providerServiceMeta: () => ["provider", "services", "meta"],
  providerAvailability: (serviceId, params = {}) => [
    "provider",
    "availability",
    String(serviceId || ""),
    params,
  ],
  providerCampaigns: () => ["provider", "campaigns"],
  providerWallet: () => ["provider", "wallet"],
  providerWalletTransactions: (params = {}) => ["provider", "wallet", "transactions", params],
  providerWalletWithdrawals: (params = {}) => ["provider", "wallet", "withdrawals", params],
  providerBankAccounts: () => ["provider", "bank-accounts"],
  providerReviews: (params = {}) => ["provider", "reviews", params],
  providerConversations: (q = "") => ["provider", "conversations", q],
  providerProfile: () => ["provider", "profile"],
};

export default queryClient;
