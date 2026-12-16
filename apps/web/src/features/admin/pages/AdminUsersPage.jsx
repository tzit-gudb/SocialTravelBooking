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
import AdminUsersTable from "../components/AdminUsersTable";
import UserDetailModal from "../components/UserDetailModal";
import UserBanDialog from "../components/UserBanDialog";
import adminUserApi from "../services/adminUserApi";

const DEFAULT_COUNTS = { all: 0, provider: 0, tourist: 0, active: 0, banned: 0 };

/**
 * Screen Orchestrator: Trang Quản lý Tài khoản Người dùng (Route: /admin/users)
 * Chỉ quản lý 2 vai trò: Nhà cung cấp (provider) và Khách du lịch (tourist).
 */
export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const roleFilter = searchParams.get("role") || "all";
  const statusFilter = searchParams.get("status") || "all";
  const [searchInput, setSearchInput, searchQuery] = useDebouncedUrlSearch(
    searchParams,
    setSearchParams,
  );
  const { page, perPage, setPage, setPerPage } = useUrlPagination(searchParams, setSearchParams);

  useEffect(() => {
    if (!searchParams.has("role") || !searchParams.has("status")) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!next.has("role")) next.set("role", "all");
          if (!next.has("status")) next.set("status", "all");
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

  const [detailUser, setDetailUser] = useState(null);
  const [banTarget, setBanTarget] = useState(null);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const {
    data: usersResponse,
    isLoading,
    isFetching,
  } = useQuery({
    queryKey: queryKeys.adminUsers({
      role: roleFilter,
      status: statusFilter,
      q: searchQuery,
      page,
      per_page: perPage,
    }),
    queryFn: () =>
      adminUserApi.listUsers({
        role: roleFilter,
        status: statusFilter,
        q: searchQuery,
        page,
        per_page: perPage,
      }),
    placeholderData: keepPreviousData,
  });

  const users = usersResponse?.data || [];
  const counts = usersResponse?.counts || DEFAULT_COUNTS;
  const meta = usersResponse?.meta || {
    current_page: page,
    last_page: 1,
    per_page: perPage,
    total: users.length,
  };

  const statusMutation = useMutation({
    mutationFn: ({ userId, payload }) => adminUserApi.updateUserStatus(userId, payload),
    onSuccess: (res, variables) => {
      const fallbackMsg =
        variables.payload.status === "banned"
          ? "Đã khóa tài khoản thành công."
          : "Đã mở khóa tài khoản thành công.";
      showToast("success", res?.message || fallbackMsg);
      setBanTarget(null);
      setDetailUser(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
    },
    onError: (err, variables) => {
      const fallbackErr =
        variables.payload.status === "banned"
          ? "Không thể khóa tài khoản."
          : "Không thể mở khóa tài khoản.";
      showToast("error", err?.message || fallbackErr);
    },
  });

  const isSubmitting = statusMutation.isPending;

  const handleViewDetail = async (userSummary) => {
    setDetailUser(userSummary);
    setIsLoadingDetail(true);
    try {
      const res = await adminUserApi.getUserDetail(userSummary.id);
      if (res?.data) setDetailUser(res.data);
    } catch (err) {
      showToast("error", err?.message || "Không thể tải chi tiết tài khoản.");
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleConfirmBan = (userId, reason) => {
    statusMutation.mutate({ userId, payload: { status: "banned", reason } });
  };

  const handleUnban = (userId) => {
    statusMutation.mutate({ userId, payload: { status: "active" } });
  };

  return (
    <AdminLayout>
      <FloatingToast
        open={Boolean(toast)}
        tone={toast?.type === "error" ? "error" : "success"}
        message={toast?.message || ""}
        onClose={() => setToast(null)}
      />

      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Typography variant="h1" className="text-2xl sm:text-3xl font-bold text-ink-primary">
              Quản lý Tài khoản
            </Typography>
            <Typography variant="body-sm" className="text-ink-subtle mt-1">
              Theo dõi tài khoản Nhà cung cấp & Khách du lịch, trạng thái kích hoạt Ví và xử lý khóa
              tài khoản vi phạm.
            </Typography>
          </div>
        </div>

        <AdminUsersTable
          users={users}
          isLoading={isLoading}
          roleFilter={roleFilter}
          onRoleFilterChange={(val) => updateParam("role", val || "all")}
          statusFilter={statusFilter}
          onStatusFilterChange={(val) => updateParam("status", val || "all")}
          searchQuery={searchInput}
          onSearchChange={setSearchInput}
          counts={counts}
          onViewDetail={handleViewDetail}
          onOpenBan={(u) => setBanTarget(u)}
          onUnban={handleUnban}
          pagination={
            <PaginationBar
              meta={meta}
              itemCount={users.length}
              itemLabel="tài khoản"
              onPageChange={setPage}
              onPerPageChange={setPerPage}
              isLoading={isFetching}
            />
          }
        />
      </div>

      <UserDetailModal
        user={detailUser}
        isLoadingDetail={isLoadingDetail}
        isSubmitting={isSubmitting}
        onClose={() => setDetailUser(null)}
        onOpenBan={(u) => setBanTarget(u)}
        onUnban={handleUnban}
      />

      <UserBanDialog
        key={banTarget?.id || "closed"}
        user={banTarget}
        isSubmitting={isSubmitting}
        onClose={() => setBanTarget(null)}
        onConfirmBan={handleConfirmBan}
      />
    </AdminLayout>
  );
}
