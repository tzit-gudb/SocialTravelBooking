import { QueryClient } from "@tanstack/react-query";

/**
 * QueryClient dùng chung toàn Mobile App:
 * - staleTime 60s cho màn khám phá & chi tiết dịch vụ -> mở lại gần như tức thì
 * - gcTime 10 phút giữ dữ liệu trong RAM khi điều hướng giữa các tab
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      gcTime: 10 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
    mutations: {
      retry: 0,
    },
  },
});

export const mobileQueryKeys = {
  exploreLocations: () => ["mobile", "explore", "locations"],
  exploreCategories: () => ["mobile", "explore", "categories"],
  exploreServices: (params = {}) => ["mobile", "explore", "services", params],
  exploreFeaturedPosts: () => ["mobile", "explore", "featured-posts"],
  exploreCampaigns: () => ["mobile", "explore", "campaigns"],
  serviceDetail: (serviceId) => ["mobile", "service", "detail", Number(serviceId)],
  touristBookings: (status = "all") => ["mobile", "tourist", "bookings", status],
  socialMyProfile: () => ["mobile", "social", "me"],
  socialFeed: (tab = "for_you") => ["mobile", "social", "feed", tab],
  socialActivity: () => ["mobile", "social", "activity"],
};

export default queryClient;
