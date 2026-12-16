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
import AdminCouponsTable from "../components/AdminCouponsTable";
import CouponFormModal from "../components/CouponFormModal";
import CouponGrantModal from "../components/CouponGrantModal";
import adminCouponApi from "../services/adminCouponApi";

const DEFAULT_COUNTS = { all: 0, active: 0, upcoming: 0, expired: 0 };

/**
 * Screen Orchestrator: Trang Quản lý Mã ưu đãi toàn sàn & Tặng mã cho Tourist (Route: /admin/coupons)
 */
export default function AdminCouponsPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get("status") || "all";
  const [searchInput, setSearchInput, searchQuery] = useDebouncedUrlSearch(
    searchParams,
    setSearchParams,
  );
  const { page, perPage, setPage, setPerPage } = useUrlPagination(searchParams, setSearchParams);

  const [toast, setToast] = useState(null);
  const [dismissedError, setDismissedError] = useState(null);
  const [formTarget, setFormTarget] = useState(null); // null = đóng, {} = tạo mới, {id,...} = sửa
  const [grantTarget, setGrantTarget] = useState(null);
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

  const updateParam = (key, value, emptyWhen = null, replace = false) => {
    if (key === "status" && value === statusFilter) return;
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

  const activeQueryKey = queryKeys.adminCoupons({
    status: statusFilter,
    q: searchQuery,
    page,
    per_page: perPage,
  });

  const {
    data: couponsResponse,
    isLoading,
    isFetching,
    error: loadError,
  } = useQuery({
    queryKey: activeQueryKey,
    queryFn: () =>
      adminCouponApi.listCoupons({
        status: statusFilter,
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
      ? { type: "error", message: loadError?.message || "Không thể tải danh sách mã ưu đãi." }
      : null);

  const coupons = couponsResponse?.data || [];
  const counts = couponsResponse?.counts || DEFAULT_COUNTS;
  const meta = couponsResponse?.meta || {
    current_page: page,
    last_page: 1,
    per_page: perPage,
    total: coupons.length,
  };

  const invalidateRelated = () => {
    queryClient.invalidateQueries({ queryKey: ["admin", "coupons"] });
    queryClient.invalidateQueries({ queryKey: queryKeys.adminBadges() });
    queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
  };

  const saveMutation = useMutation({
    mutationFn: ({ payload, couponId }) =>
      couponId
        ? adminCouponApi.updateCoupon(couponId, payload)
        : adminCouponApi.createCoupon(payload),
    onSuccess: (res, variables) => {
      showToast("success", res?.message || "Đã lưu mã ưu đãi thành công.");
      setFormTarget(null);

      if (res?.data) {
        const saved = res.data;
        const matchesFilter = statusFilter === "all" || saved.computed_status === statusFilter;

        queryClient.setQueryData(activeQueryKey, (prev) => {
          if (!prev) return prev;
          const prevList = Array.isArray(prev.data) ? prev.data : [];
          const nextCounts = { ...(prev.counts || DEFAULT_COUNTS) };

          if (variables.couponId) {
            const existing = prevList.find((c) => c.id === variables.couponId);
            if (
              existing?.computed_status &&
              saved.computed_status &&
              existing.computed_status !== saved.computed_status
            ) {
              nextCounts[existing.computed_status] = Math.max(
                0,
                (nextCounts[existing.computed_status] || 0) - 1,
              );
              nextCounts[saved.computed_status] = (nextCounts[saved.computed_status] || 0) + 1;
            }
            return {
              ...prev,
              counts: nextCounts,
              data: matchesFilter
                ? prevList.map((c) => (c.id === variables.couponId ? saved : c))
                : prevList.filter((c) => c.id !== variables.couponId),
            };
          }

          nextCounts.all = (nextCounts.all || 0) + 1;
          if (saved.computed_status) {
            nextCounts[saved.computed_status] = (nextCounts[saved.computed_status] || 0) + 1;
          }
          return {
            ...prev,
            counts: nextCounts,
            data: matchesFilter ? [saved, ...prevList.filter((c) => c.id !== saved.id)] : prevList,
          };
        });
      }

      invalidateRelated();
    },
    onError: (err) => {
      showToast("error", err?.message || "Không thể lưu mã ưu đãi.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (coupon) => adminCouponApi.deleteCoupon(coupon.id),
    onSuccess: (res, coupon) => {
      showToast("success", res?.message || "Đã xóa mã ưu đãi.");
      queryClient.setQueryData(activeQueryKey, (prev) => {
        if (!prev) return prev;
        const prevList = Array.isArray(prev.data) ? prev.data : [];
        const nextCounts = { ...(prev.counts || DEFAULT_COUNTS) };
        nextCounts.all = Math.max(0, (nextCounts.all || 0) - 1);
        if (coupon.computed_status && nextCounts[coupon.computed_status] !== undefined) {
          nextCounts[coupon.computed_status] = Math.max(
            0,
            (nextCounts[coupon.computed_status] || 0) - 1,
          );
        }
        return {
          ...prev,
          counts: nextCounts,
          data: prevList.filter((c) => c.id !== coupon.id),
        };
      });
      invalidateRelated();
    },
    onError: (err) => {
      showToast("error", err?.message || "Không thể xóa mã ưu đãi.");
    },
  });

  const grantMutation = useMutation({
    mutationFn: ({ couponId, payload }) => adminCouponApi.grantCouponToTourists(couponId, payload),
    onSuccess: (res, variables) => {
      showToast("success", res?.message || "Đã tặng mã ưu đãi cho khách du lịch.");
      setGrantTarget(null);
      queryClient.setQueryData(activeQueryKey, (prev) => {
        if (!prev) return prev;
        const prevList = Array.isArray(prev.data) ? prev.data : [];
        return {
          ...prev,
          data: prevList.map((c) =>
            c.id === variables.couponId
              ? {
                  ...c,
                  grants_count:
                    res?.total_grants !== undefined
                      ? res.total_grants
                      : (c.grants_count || 0) + (res?.granted_count || 0),
                }
              : c,
          ),
        };
      });
      invalidateRelated();
    },
    onError: (err) => {
      showToast("error", err?.message || "Không thể tặng mã ưu đãi.");
    },
  });

  const isSubmitting = saveMutation.isPending || grantMutation.isPending;

  const handleSaveCoupon = (payload, couponId) => {
    saveMutation.mutate({ payload, couponId });
  };

  const handleDeleteCoupon = (coupon) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa mã ưu đãi "${coupon.code}"?`)) return;
    deleteMutation.mutate(coupon);
  };

  const handleConfirmGrant = (couponId, payload) => {
    grantMutation.mutate({ couponId, payload });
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
              Mã ưu đãi toàn sàn
            </Typography>
            <Typography variant="body-sm" className="text-ink-subtle mt-1">
              Tạo chiến dịch giảm giá, theo dõi lượt sử dụng và tặng mã ưu đãi trực tiếp cho Khách
              du lịch.
            </Typography>
          </div>

          <button
            type="button"
            onClick={() => setFormTarget({})}
            className="px-4 py-2 rounded-lg bg-brand-primary hover:bg-brand-hover text-white text-sm font-semibold transition-colors cursor-pointer self-start"
          >
            Tạo mã ưu đãi
          </button>
        </div>

        <div
          className={`transition-opacity ${isFetching && !isLoading ? "opacity-75" : "opacity-100"}`}
        >
          <AdminCouponsTable
            coupons={coupons}
            isLoading={isLoading}
            statusFilter={statusFilter}
            onStatusFilterChange={(val) => updateParam("status", val || "all")}
            searchQuery={searchInput}
            onSearchChange={setSearchInput}
            counts={counts}
            onEdit={(c) => setFormTarget(c)}
            onDelete={handleDeleteCoupon}
            onOpenGrant={(c) => setGrantTarget(c)}
            pagination={
              <PaginationBar
                meta={meta}
                itemCount={coupons.length}
                itemLabel="mã ưu đãi"
                onPageChange={setPage}
                onPerPageChange={setPerPage}
                isLoading={isFetching}
              />
            }
          />
        </div>
      </div>

      <CouponFormModal
        key={formTarget?.id || (formTarget ? "create" : "closed")}
        coupon={formTarget}
        isOpen={Boolean(formTarget)}
        isSubmitting={isSubmitting}
        onClose={() => setFormTarget(null)}
        onSubmit={handleSaveCoupon}
      />

      <CouponGrantModal
        key={grantTarget?.id || "closed"}
        coupon={grantTarget}
        isSubmitting={isSubmitting}
        onClose={() => setGrantTarget(null)}
        onConfirmGrant={handleConfirmGrant}
      />
    </AdminLayout>
  );
}
