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
import adminKycService from "../services/adminKycService";
import ProviderKycTable from "../components/ProviderKycTable";
import KycDetailModal from "../components/KycDetailModal";
import KycRejectDialog from "../components/KycRejectDialog";

/**
 * Screen Orchestrator: Trang Kiểm duyệt Nhà cung cấp (Route: /admin/providers)
 * Sử dụng AdminLayout và thanh AdminSidebar dùng chung.
 */
export default function AdminProviderKycPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get("status") || "all";
  const [searchInput, setSearchInput, searchQuery] = useDebouncedUrlSearch(
    searchParams,
    setSearchParams,
  );
  const { page, perPage, setPage, setPerPage } = useUrlPagination(searchParams, setSearchParams);

  useEffect(() => {
    if (!searchParams.has("status")) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("status", "all");
          return next;
        },
        { replace: true },
      );
    }
  }, [searchParams, setSearchParams]);

  const handleStatusFilterChange = (nextStatus) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("status", nextStatus || "all");
      next.delete("page");
      return next;
    });
  };

  const [selectedProvider, setSelectedProvider] = useState(null);
  const [rejectingProvider, setRejectingProvider] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (message) => {
    setToastMessage(message);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const {
    data: kycResponse,
    isLoading,
    isFetching,
  } = useQuery({
    queryKey: queryKeys.adminKyc({
      status: statusFilter,
      search: searchQuery,
      page,
      per_page: perPage,
    }),
    queryFn: () =>
      adminKycService.fetchKycProviders({
        status: statusFilter,
        search: searchQuery,
        page,
        per_page: perPage,
      }),
    placeholderData: keepPreviousData,
  });

  const providers = kycResponse?.data || [];
  const pendingCount = kycResponse?.meta?.pending_count ?? 0;
  const meta = kycResponse?.meta || {
    current_page: page,
    last_page: 1,
    per_page: perPage,
    total: providers.length,
  };

  const approveMutation = useMutation({
    mutationFn: (id) => adminKycService.approveKyc(id),
    onSuccess: (res) => {
      showToast(res?.message || "Đã phê duyệt đối tác thành công!");
      setSelectedProvider(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "kyc"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }) => adminKycService.rejectKyc(id, reason),
    onSuccess: (res) => {
      showToast(res?.message || "Đã gửi thông báo từ chối hồ sơ đối tác.");
      setRejectingProvider(null);
      setSelectedProvider(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "kyc"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
    },
  });

  const handleApprove = async (id) => {
    await approveMutation.mutateAsync(id);
  };

  const handleRequestReject = (provider) => {
    setRejectingProvider(provider);
  };

  const handleConfirmReject = async (reason) => {
    if (!rejectingProvider) return;
    await rejectMutation.mutateAsync({ id: rejectingProvider.id, reason });
  };

  return (
    <AdminLayout pendingCount={pendingCount}>
      <FloatingToast
        open={Boolean(toastMessage)}
        tone="success"
        message={toastMessage || ""}
        onClose={() => setToastMessage(null)}
      />

      <div className="space-y-6">
        {/* Header trang KYC */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Typography variant="h1" className="text-2xl sm:text-3xl font-bold text-ink-primary">
              Kiểm duyệt Nhà cung cấp
            </Typography>
            <Typography variant="body-sm" className="text-ink-subtle mt-1">
              Thẩm định giấy phép kinh doanh lữ hành và cấp quyền mở bán tour & lưu trú trên sàn.
            </Typography>
          </div>

          {pendingCount > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-700 self-start">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              <span>{pendingCount} hồ sơ đang chờ xét duyệt</span>
            </span>
          )}
        </div>

        {/* Bảng danh sách & Bộ lọc */}
        <ProviderKycTable
          providers={providers}
          isLoading={isLoading}
          statusFilter={statusFilter}
          onStatusFilterChange={handleStatusFilterChange}
          searchQuery={searchInput}
          onSearchChange={setSearchInput}
          onViewDetail={(item) => setSelectedProvider(item)}
          onApproveQuick={handleApprove}
          onRequestReject={handleRequestReject}
          pendingCount={pendingCount}
          pagination={
            <PaginationBar
              meta={meta}
              itemCount={providers.length}
              itemLabel="hồ sơ đối tác"
              onPageChange={setPage}
              onPerPageChange={setPerPage}
              isLoading={isFetching}
            />
          }
        />
      </div>

      {/* Modal Xem chi tiết & Thẩm định tài liệu */}
      {selectedProvider && (
        <KycDetailModal
          key={selectedProvider.id}
          provider={selectedProvider}
          isOpen={Boolean(selectedProvider)}
          onClose={() => setSelectedProvider(null)}
          onApprove={handleApprove}
          onRequestReject={handleRequestReject}
        />
      )}

      {/* Hộp thoại Nhập lý do Từ chối hồ sơ */}
      <KycRejectDialog
        isOpen={Boolean(rejectingProvider)}
        providerName={rejectingProvider?.business_name || ""}
        onClose={() => setRejectingProvider(null)}
        onConfirm={handleConfirmReject}
      />
    </AdminLayout>
  );
}
