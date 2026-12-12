import React, { useState, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import AdminLayout from "../layouts/AdminLayout";
import FloatingToast from "../../../components/ui/FloatingToast";
import Typography from "../../../components/ui/Typography";
import { useDebouncedUrlSearch } from "../../../hooks/useDebouncedUrlSearch";
import { queryKeys } from "../../../lib/queryClient";
import CatalogCrudTable from "../components/CatalogCrudTable";
import CatalogFormModal from "../components/CatalogFormModal";
import adminCatalogApi from "../services/adminCatalogApi";

const ADD_BUTTON_LABELS = {
  locations: "Thêm điểm đến",
  categories: "Thêm danh mục",
  businessTypes: "Thêm loại hình",
  serviceAmenities: "Thêm tiện nghi dịch vụ",
  roomAmenities: "Thêm tiện nghi phòng",
  includes: "Thêm mục bao gồm",
  excludes: "Thêm mục không bao gồm",
  policies: "Thêm chính sách",
};

/**
 * Screen Orchestrator: Trang Cấu hình Hệ thống & Dữ liệu gốc (Route: /admin/settings)
 * Quản lý Locations, Categories và BusinessTypes khớp 100% schema DB.
 */
export default function AdminSettingsPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") || "locations";
  const [searchInput, setSearchInput, searchQuery] = useDebouncedUrlSearch(
    searchParams,
    setSearchParams,
  );

  const [toast, setToast] = useState(null);
  const [dismissedError, setDismissedError] = useState(null);
  const [modalTarget, setModalTarget] = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = (type, message) => {
    setToast({ type, message });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const activeQueryKey = queryKeys.adminSettings(activeTab, { q: searchQuery });

  const {
    data: listResponse,
    isLoading,
    isFetching,
    error: loadError,
  } = useQuery({
    queryKey: activeQueryKey,
    queryFn: () => adminCatalogApi.list(activeTab, searchQuery),
    placeholderData: keepPreviousData,
    staleTime: 45 * 1000,
  });

  const { data: allLocationsResponse } = useQuery({
    queryKey: queryKeys.adminSettings("locations", { q: "" }),
    queryFn: () => adminCatalogApi.list("locations", ""),
    enabled: activeTab === "locations",
    staleTime: 45 * 1000,
  });

  const activeToast =
    toast ||
    (loadError && loadError !== dismissedError
      ? { type: "error", message: loadError?.message || "Không thể tải dữ liệu cấu hình." }
      : null);

  const items = listResponse?.data || [];
  const allLocations = allLocationsResponse?.data || [];

  const patchSettingsCache = (tab, updater) => {
    const targetKey = queryKeys.adminSettings(tab, { q: searchQuery });
    queryClient.setQueryData(targetKey, (prev) => {
      if (!prev) return prev;
      const prevRows = Array.isArray(prev.data) ? prev.data : [];
      return { ...prev, data: updater(prevRows) };
    });

    if (tab === "locations" && searchQuery) {
      queryClient.setQueryData(queryKeys.adminSettings("locations", { q: "" }), (prev) => {
        if (!prev) return prev;
        const prevRows = Array.isArray(prev.data) ? prev.data : [];
        return { ...prev, data: updater(prevRows) };
      });
    }
  };

  const invalidateRelated = (tab) => {
    queryClient.invalidateQueries({ queryKey: ["admin", "settings", tab] });
    queryClient.invalidateQueries({ queryKey: queryKeys.adminBadges() });
    queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
  };

  const saveMutation = useMutation({
    mutationFn: ({ tab, payload, id }) =>
      id ? adminCatalogApi.update(tab, id, payload) : adminCatalogApi.create(tab, payload),
    onSuccess: (res, variables) => {
      showToast("success", res?.message || "Đã lưu cấu hình thành công.");
      setModalTarget(null);
      if (res?.data) {
        const saved = res.data;
        patchSettingsCache(variables.tab, (rows) =>
          variables.id
            ? rows.map((row) => (row.id === variables.id ? saved : row))
            : [saved, ...rows.filter((row) => row.id !== saved.id)],
        );
      }
      invalidateRelated(variables.tab);
    },
    onError: (err) => {
      showToast("error", err?.message || "Không thể lưu dữ liệu cấu hình.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: ({ tab, id }) => adminCatalogApi.remove(tab, id),
    onSuccess: (res, variables) => {
      showToast("success", res?.message || "Đã xóa bản ghi thành công.");
      patchSettingsCache(variables.tab, (rows) => rows.filter((row) => row.id !== variables.id));
      invalidateRelated(variables.tab);
    },
    onError: (err) => {
      showToast("error", err?.message || "Không thể xóa bản ghi này.");
    },
  });

  const isSubmitting = saveMutation.isPending;

  const handleTabChange = (nextTab) => {
    const resolvedTab = nextTab || "locations";
    if (resolvedTab === activeTab && !searchInput && !searchQuery) return;
    setSearchInput("");
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("tab", resolvedTab);
      next.delete("q");
      return next;
    });
  };

  const handleSave = (payload, id) => {
    saveMutation.mutate({ tab: activeTab, payload, id });
  };

  const handleDelete = (item) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa "${item.name}"?`)) return;
    deleteMutation.mutate({ tab: activeTab, id: item.id });
  };

  return (
    <AdminLayout>
      <FloatingToast
        open={Boolean(activeToast)}
        tone={activeToast?.type === "error" ? "error" : "success"}
        message={activeToast?.message || ""}
        onClose={() => {
          if (toast) setToast(null);
          else if (loadError) setDismissedError(loadError);
        }}
      />

      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Typography variant="h1" className="text-2xl sm:text-3xl font-bold text-ink-primary">
              Cấu hình Hệ thống
            </Typography>
            <Typography variant="body-sm" className="text-ink-subtle mt-1">
              Quản lý Điểm đến, Danh mục dịch vụ và Loại hình kinh doanh dùng chung trên toàn sàn.
            </Typography>
          </div>

          <button
            type="button"
            onClick={() => setModalTarget({})}
            className="px-4 py-2 rounded-lg bg-brand-primary hover:bg-brand-hover text-white text-sm font-semibold transition-colors cursor-pointer self-start"
          >
            {ADD_BUTTON_LABELS[activeTab] || "Thêm mới"}
          </button>
        </div>

        <div
          className={`transition-opacity ${isFetching && !isLoading ? "opacity-75" : "opacity-100"}`}
        >
          <CatalogCrudTable
            activeTab={activeTab}
            onTabChange={handleTabChange}
            items={items}
            isLoading={isLoading}
            searchQuery={searchInput}
            onSearchChange={setSearchInput}
            onEdit={(row) => setModalTarget(row)}
            onDelete={handleDelete}
          />
        </div>
      </div>

      <CatalogFormModal
        key={`${activeTab}-${modalTarget?.id || (modalTarget ? "create" : "closed")}`}
        activeTab={activeTab}
        item={modalTarget}
        allLocations={allLocations}
        isOpen={Boolean(modalTarget)}
        isSubmitting={isSubmitting}
        onClose={() => setModalTarget(null)}
        onSubmit={handleSave}
      />
    </AdminLayout>
  );
}
