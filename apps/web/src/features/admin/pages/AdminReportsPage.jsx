import React, { useState, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import AdminLayout from "../layouts/AdminLayout";
import FloatingToast from "../../../components/ui/FloatingToast";
import PaginationBar from "../../../components/ui/PaginationBar";
import Typography from "../../../components/ui/Typography";
import { useDebouncedUrlSearch } from "../../../hooks/useDebouncedUrlSearch";
import { useUrlPagination } from "../../../hooks/useUrlPagination";
import { queryKeys } from "../../../lib/queryClient";
import AdminReportsTable from "../components/AdminReportsTable";
import ReportDetailModal from "../components/ReportDetailModal";
import adminReportApi from "../services/adminReportApi";

const DEFAULT_COUNTS = {
  all: 0,
  pending: 0,
  resolved_hidden: 0,
  dismissed: 0,
};

/**
 * Screen Orchestrator: Trang Kiểm duyệt Nội dung & Báo cáo Cộng đồng (Route: /admin/reports)
 */
export default function AdminReportsPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get("status") || "pending";
  const typeFilter = searchParams.get("type") || "all";
  const sourceFilter = searchParams.get("source") || "all";
  const [searchInput, setSearchInput, searchQuery] = useDebouncedUrlSearch(
    searchParams,
    setSearchParams,
  );
  const { page, perPage, setPage, setPerPage } = useUrlPagination(searchParams, setSearchParams);

  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [toast, setToast] = useState(null);
  const [dismissedError, setDismissedError] = useState(null);
  const [detailReport, setDetailReport] = useState(null);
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

  const updateParam = (key, value) => {
    if (
      (key === "status" && value === statusFilter) ||
      (key === "type" && value === typeFilter) ||
      (key === "source" && value === sourceFilter)
    ) {
      return;
    }
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set(key, value);
      next.delete("page");
      return next;
    });
  };

  const activeQueryKey = queryKeys.adminReports({
    status: statusFilter,
    type: typeFilter,
    source: sourceFilter,
    q: searchQuery,
    page,
    per_page: perPage,
  });

  const {
    data: reportsResponse,
    isLoading,
    isFetching,
    error: loadError,
  } = useQuery({
    queryKey: activeQueryKey,
    queryFn: () =>
      adminReportApi.listReports({
        status: statusFilter,
        type: typeFilter,
        source: sourceFilter,
        q: searchQuery,
        page,
        per_page: perPage,
      }),
    placeholderData: keepPreviousData,
    staleTime: 45 * 1000,
  });

  const activeToast =
    toast ||
    (loadError && loadError !== dismissedError
      ? {
          type: "error",
          message: loadError?.message || "Không thể tải danh sách báo cáo cộng đồng.",
        }
      : null);

  const reports = reportsResponse?.data || [];
  const counts = reportsResponse?.counts || DEFAULT_COUNTS;
  const meta = reportsResponse?.meta || {
    current_page: page,
    last_page: 1,
    per_page: perPage,
    total: reports.length,
  };

  const resolveMutation = useMutation({
    mutationFn: ({ reportId, action, resolutionNote }) =>
      adminReportApi.resolveReport(reportId, {
        action,
        resolution_note: resolutionNote?.trim() || null,
      }),
    onSuccess: (res, variables) => {
      showToast("success", res?.message || "Đã xử lý báo cáo vi phạm.");
      setDetailReport(null);

      const updated = res?.data;
      const nextStatus =
        updated?.status || (variables.action === "dismiss" ? "dismissed" : "resolved_hidden");
      const matchesFilter = statusFilter === "all" || statusFilter === nextStatus;

      queryClient.setQueryData(activeQueryKey, (prev) => {
        if (!prev) return prev;
        const prevList = Array.isArray(prev.data) ? prev.data : [];
        const existing = prevList.find((r) => r.id === variables.reportId);
        const prevStatus = existing?.status || "pending";
        const nextCounts = { ...(prev.counts || DEFAULT_COUNTS) };

        if (prevStatus !== nextStatus) {
          if (nextCounts[prevStatus] !== undefined) {
            nextCounts[prevStatus] = Math.max(0, (nextCounts[prevStatus] || 0) - 1);
          }
          if (nextCounts[nextStatus] !== undefined) {
            nextCounts[nextStatus] = (nextCounts[nextStatus] || 0) + 1;
          }
        }

        return {
          ...prev,
          counts: nextCounts,
          data: matchesFilter
            ? prevList.map((r) =>
                r.id === variables.reportId ? updated || { ...r, status: nextStatus } : r,
              )
            : prevList.filter((r) => r.id !== variables.reportId),
        };
      });

      queryClient.invalidateQueries({ queryKey: ["admin", "reports"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.adminBadges() });
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
    },
    onError: (err) => {
      showToast("error", err?.message || "Không thể xử lý báo cáo.");
    },
  });

  const isSubmitting = resolveMutation.isPending;

  const handleViewDetail = async (reportSummary) => {
    setDetailReport(reportSummary);
    setIsLoadingDetail(true);
    try {
      const res = await adminReportApi.getReportDetail(reportSummary.id);
      if (res?.data) setDetailReport(res.data);
    } catch (err) {
      showToast("error", err?.message || "Không thể tải chi tiết báo cáo.");
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleResolve = (reportId, action, resolutionNote) => {
    resolveMutation.mutate({ reportId, action, resolutionNote });
  };

  const pendingCount = counts?.pending || 0;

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
              Báo cáo cộng đồng
            </Typography>
            <Typography variant="body-sm" className="text-ink-subtle mt-1">
              Kiểm duyệt các bài viết và bình luận bị báo cáo vi phạm trên mạng xã hội du lịch.
            </Typography>
          </div>

          {pendingCount > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-700 self-start">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              <span>{pendingCount} báo cáo chờ xử lý</span>
            </span>
          )}
        </div>

        <div
          className={`transition-opacity ${isFetching && !isLoading ? "opacity-75" : "opacity-100"}`}
        >
          <AdminReportsTable
            reports={reports}
            isLoading={isLoading}
            statusFilter={statusFilter}
            onStatusFilterChange={(val) => updateParam("status", val || "pending")}
            typeFilter={typeFilter}
            onTypeFilterChange={(val) => updateParam("type", val || "all")}
            sourceFilter={sourceFilter}
            onSourceFilterChange={(val) => updateParam("source", val || "all")}
            searchQuery={searchInput}
            onSearchChange={setSearchInput}
            counts={counts}
            onViewDetail={handleViewDetail}
            pagination={
              <PaginationBar
                meta={meta}
                itemCount={reports.length}
                itemLabel="báo cáo vi phạm"
                onPageChange={setPage}
                onPerPageChange={setPerPage}
                isLoading={isFetching}
              />
            }
          />
        </div>
      </div>

      <ReportDetailModal
        key={detailReport?.id || "closed"}
        report={detailReport}
        isLoadingDetail={isLoadingDetail}
        isSubmitting={isSubmitting}
        onClose={() => setDetailReport(null)}
        onResolve={handleResolve}
      />
    </AdminLayout>
  );
}
