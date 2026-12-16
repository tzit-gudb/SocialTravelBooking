import React, { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import AdminLayout from "../layouts/AdminLayout";
import FloatingToast from "../../../components/ui/FloatingToast";
import PaginationBar from "../../../components/ui/PaginationBar";
import Typography from "../../../components/ui/Typography";
import { useDebouncedUrlSearch } from "../../../hooks/useDebouncedUrlSearch";
import { useUrlPagination } from "../../../hooks/useUrlPagination";
import { queryKeys } from "../../../lib/queryClient";
import ServiceModerationTable from "../components/ServiceModerationTable";
import ServiceDetailReviewModal from "../components/ServiceDetailReviewModal";
import ServiceRejectDialog from "../components/ServiceRejectDialog";
import adminServiceModerationApi from "../services/adminServiceModerationApi";

const DEFAULT_SERVICE_COUNTS = { pending_review: 0, active: 0, rejected: 0 };

/**
 * Screen Orchestrator: Trang Kiểm duyệt Dịch vụ (Route: /admin/services)
 * Đồng bộ cấu trúc & ngôn ngữ thiết kế với AdminProviderKycPage.
 */
export default function AdminServiceModerationPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get("status") || "pending_review";
  const typeFilter = searchParams.get("type") || "all";
  const [searchInput, setSearchInput, searchQuery] = useDebouncedUrlSearch(
    searchParams,
    setSearchParams,
  );
  const { page, perPage, setPage, setPerPage } = useUrlPagination(searchParams, setSearchParams);

  useEffect(() => {
    if (!searchParams.has("status") || !searchParams.has("type")) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!next.has("status")) next.set("status", "pending_review");
          if (!next.has("type")) next.set("type", "all");
          return next;
        },
        { replace: true },
      );
    }
  }, [searchParams, setSearchParams]);

  const updateParam = (key, value, emptyWhen = null, replace = false) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (emptyWhen !== null && value === emptyWhen) next.delete(key);
        else next.set(key, value);
        next.delete("page");
        return next;
      },
      { replace },
    );
  };

  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [toast, setToast] = useState(null);

  const [detailService, setDetailService] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const {
    data: servicesResponse,
    isLoading,
    isFetching,
  } = useQuery({
    queryKey: queryKeys.adminServices({
      status: statusFilter,
      type: typeFilter,
      q: searchQuery,
      page,
      per_page: perPage,
    }),
    queryFn: () =>
      adminServiceModerationApi.listServices({
        status: statusFilter,
        type: typeFilter,
        q: searchQuery,
        page,
        per_page: perPage,
      }),
    placeholderData: keepPreviousData,
  });

  const services = servicesResponse?.data || [];
  const counts = servicesResponse?.counts || DEFAULT_SERVICE_COUNTS;
  const meta = servicesResponse?.meta || {
    current_page: page,
    last_page: 1,
    per_page: perPage,
    total: services.length,
  };

  const approveMutation = useMutation({
    mutationFn: (serviceId) => adminServiceModerationApi.approveService(serviceId),
    onSuccess: () => {
      showToast("success", "Đã phê duyệt dịch vụ hiển thị công khai trên sàn.");
      setDetailService(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "services"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
    },
    onError: (err) => {
      showToast("error", err?.message || "Không thể phê duyệt dịch vụ.");
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ serviceId, reason }) =>
      adminServiceModerationApi.rejectService(serviceId, reason),
    onSuccess: () => {
      showToast("success", "Đã từ chối dịch vụ và gửi phản hồi cho đối tác.");
      setRejectTarget(null);
      setDetailService(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "services"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
    },
    onError: (err) => {
      showToast("error", err?.message || "Không thể từ chối dịch vụ.");
    },
  });

  const isSubmitting = approveMutation.isPending || rejectMutation.isPending;

  const handleReviewDetail = async (serviceSummary) => {
    setDetailService(serviceSummary);
    setIsLoadingDetail(true);
    try {
      const res = await adminServiceModerationApi.getServiceDetail(serviceSummary.id);
      if (res?.data) setDetailService(res.data);
    } catch (err) {
      showToast("error", err?.message || "Không thể tải chi tiết dịch vụ.");
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleApprove = (serviceId) => {
    approveMutation.mutate(serviceId);
  };

  const handleConfirmReject = (serviceId, reason) => {
    rejectMutation.mutate({ serviceId, reason });
  };

  const pendingCount = counts?.pending_review || 0;

  return (
    <AdminLayout>
      <FloatingToast
        open={Boolean(toast)}
        tone={toast?.type === "error" ? "error" : "success"}
        message={toast?.message || ""}
        onClose={() => setToast(null)}
      />

      <div className="space-y-6">
        {/* Header trang Kiểm duyệt Dịch vụ */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Typography variant="h1" className="text-2xl sm:text-3xl font-bold text-ink-primary">
              Kiểm duyệt Dịch vụ
            </Typography>
            <Typography variant="body-sm" className="text-ink-subtle mt-1">
              Kiểm tra nội dung, hình ảnh, lịch trình và phê duyệt dịch vụ trước khi mở bán trên
              sàn.
            </Typography>
          </div>

          {pendingCount > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-700 self-start">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              <span>{pendingCount} dịch vụ đang chờ xét duyệt</span>
            </span>
          )}
        </div>

        {/* Bảng danh sách & Bộ lọc tích hợp */}
        <ServiceModerationTable
          services={services}
          isLoading={isLoading}
          statusFilter={statusFilter}
          onStatusFilterChange={(val) => updateParam("status", val || "pending_review")}
          typeFilter={typeFilter}
          onTypeFilterChange={(val) => updateParam("type", val || "all")}
          searchQuery={searchInput}
          onSearchChange={setSearchInput}
          counts={counts}
          onReviewDetail={handleReviewDetail}
          onQuickApprove={handleApprove}
          onOpenReject={(svc) => setRejectTarget(svc)}
          pagination={
            <PaginationBar
              meta={meta}
              itemCount={services.length}
              itemLabel="dịch vụ"
              onPageChange={setPage}
              onPerPageChange={setPerPage}
              isLoading={isFetching}
            />
          }
        />
      </div>

      {/* Modal Xem chi tiết & Thẩm định dịch vụ */}
      <ServiceDetailReviewModal
        service={detailService}
        isLoadingDetail={isLoadingDetail}
        isSubmitting={isSubmitting}
        onClose={() => setDetailService(null)}
        onApprove={handleApprove}
        onOpenReject={(svc) => setRejectTarget(svc)}
      />

      {/* Hộp thoại Nhập lý do Từ chối dịch vụ */}
      <ServiceRejectDialog
        key={rejectTarget?.id || "closed"}
        service={rejectTarget}
        isSubmitting={isSubmitting}
        onClose={() => setRejectTarget(null)}
        onConfirmReject={handleConfirmReject}
      />
    </AdminLayout>
  );
}
