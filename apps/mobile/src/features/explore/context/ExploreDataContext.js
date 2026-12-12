import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { mobileQueryKeys } from "../../../lib/queryClient";
import exploreService from "../services/exploreService";

const ExploreDataContext = createContext(null);

const CATALOG_STALE_MS = 5 * 60 * 1000;
const FEED_STALE_MS = 60 * 1000;

/**
 * Context nạp trước toàn bộ dữ liệu Trang chủ qua TanStack Query (cache + deduplication).
 * Khi bootstrap hoàn tất (thành công hoặc fallback an toàn), SplashScreen mới ẩn đi.
 */
export function ExploreDataProvider({ children }) {
  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const results = useQueries({
    queries: [
      {
        queryKey: mobileQueryKeys.exploreLocations(),
        queryFn: async () => {
          const res = await exploreService.fetchLocations();
          return Array.isArray(res?.data) ? res.data : [];
        },
        staleTime: CATALOG_STALE_MS,
      },
      {
        queryKey: mobileQueryKeys.exploreCategories(),
        queryFn: async () => {
          const res = await exploreService.fetchCategories();
          return Array.isArray(res?.data) ? res.data : [];
        },
        staleTime: CATALOG_STALE_MS,
      },
      {
        queryKey: mobileQueryKeys.exploreServices({ per_page: 20 }),
        queryFn: async () => {
          const res = await exploreService.fetchServices({ per_page: 20 });
          return Array.isArray(res?.data) ? res.data : [];
        },
        staleTime: FEED_STALE_MS,
      },
      {
        queryKey: mobileQueryKeys.exploreFeaturedPosts(),
        queryFn: async () => {
          const res = await exploreService.fetchFeaturedPosts(6);
          return Array.isArray(res?.data) ? res.data.slice(0, 6) : [];
        },
        staleTime: FEED_STALE_MS,
      },
      {
        queryKey: mobileQueryKeys.exploreCampaigns(),
        queryFn: async () => {
          const res = await exploreService.fetchActiveCampaigns();
          return Array.isArray(res?.data) ? res.data : [];
        },
        staleTime: CATALOG_STALE_MS,
      },
    ],
  });

  const [locQuery, catQuery, svcQuery, postQuery, campQuery] = results;

  const isBootstrapped = results.every((q) => !q.isPending);

  const refreshExploreData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await queryClient.invalidateQueries({ queryKey: ["mobile", "explore"] });
    } finally {
      setIsRefreshing(false);
    }
  }, [queryClient]);

  const value = useMemo(
    () => ({
      locations: locQuery.data ?? [],
      categories: catQuery.data ?? [],
      services: svcQuery.data ?? [],
      featuredPosts: postQuery.data ?? [],
      campaigns: campQuery.data ?? [],
      isBootstrapped,
      isRefreshing,
      refreshExploreData,
    }),
    [
      locQuery.data,
      catQuery.data,
      svcQuery.data,
      postQuery.data,
      campQuery.data,
      isBootstrapped,
      isRefreshing,
      refreshExploreData,
    ],
  );

  return <ExploreDataContext.Provider value={value}>{children}</ExploreDataContext.Provider>;
}

export function useExploreData() {
  const ctx = useContext(ExploreDataContext);
  if (!ctx) {
    throw new Error("useExploreData phải được gọi bên trong ExploreDataProvider");
  }
  return ctx;
}
