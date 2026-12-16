import React, { useState, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import AdminLayout from "../layouts/AdminLayout";
import FloatingToast from "../../../components/ui/FloatingToast";
import PaginationBar from "../../../components/ui/PaginationBar";
import Typography from "../../../components/ui/Typography";
import { useDebouncedUrlSearch } from "../../../hooks/useDebouncedUrlSearch";
import { useUrlPagination } from "../../../hooks/useUrlPagination";
import { queryKeys } from "../../../lib/queryClient";
import { echo } from "../../../lib/echo";
import AdminBookingsTable from "../components/AdminBookingsTable";
import BookingOversightModal from "../components/BookingOversightModal";
import adminBookingApi from "../services/adminBookingApi";

const DEFAULT_BOOKING_COUNTS = {
  all: 0,
  pending_payment: 0,
  confirmed: 0,
  checked_in: 0,
  completed: 0,
  cancelled: 0,
};

/**
 * Screen Orchestrator: Trang Giám sát Đơn đặt chỗ & Đối soát Ví (Route: /admin/bookings)
 */
export default function AdminBookingsPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get("status") || "all";
  const paymentFilter = searchParams.get("payment_status") || "all";
  const [searchInput, setSearchInput, searchQuery] = useDebouncedUrlSearch(
    searchParams,
    setSearchParams,
  );
  const { page, perPage, setPage, setPerPage } = useUrlPagination(searchParams, setSearchParams);

  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [errorToast, setErrorToast] = useState(null);
  const [detailBooking, setDetailBooking] = useState(null);
  const detailBookingIdRef = useRef(null);

  useEffect(() => {
    detailBookingIdRef.current = detailBooking?.id ?? null;
  }, [detailBooking?.id]);

  useEffect(() => {
    if (!searchParams.has("status") || !searchParams.has("payment_status")) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!next.has("status")) next.set("status", "all");
          if (!next.has("payment_status")) next.set("payment_status", "all");
          return next;
        },
        { replace: true },
      );
    }
  }, [searchParams, setSearchParams]);

  const updateParam = (key, value) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set(key, value);
      next.delete("page");
      return next;
    });
  };

  const currentQueryKey = queryKeys.adminBookings({
    status: statusFilter,
    payment_status: paymentFilter,
    q: searchQuery,
    page,
    per_page: perPage,
  });

  const {
    data: bookingsResponse,
    isLoading,
    isFetching,
  } = useQuery({
    queryKey: currentQueryKey,
    queryFn: () =>
      adminBookingApi.listBookings({
        status: statusFilter,
        payment_status: paymentFilter,
        q: searchQuery,
        page,
        per_page: perPage,
      }),
    placeholderData: keepPreviousData,
  });

  const bookings = bookingsResponse?.data || [];
  const counts = bookingsResponse?.counts || DEFAULT_BOOKING_COUNTS;
  const meta = bookingsResponse?.meta || {
    current_page: page,
    last_page: 1,
    per_page: perPage,
    total: bookings.length,
  };

  useEffect(() => {
    const channel = echo.private("admin.operations");

    const handleBookingUpdated = async (payload) => {
      if (!payload?.booking_id) return;

      queryClient.setQueriesData({ queryKey: ["admin", "bookings"] }, (old) => {
        if (!old?.data) return old;
        return {
          ...old,
          data: old.data.map((item) =>
            item.id === payload.booking_id
              ? {
                  ...item,
                  status: payload.status || item.status,
                  checked_in_at: payload.checked_in_at ?? item.checked_in_at,
                  cancelled_at: payload.cancelled_at ?? item.cancelled_at,
                  cancel_reason: payload.cancel_reason ?? item.cancel_reason,
                }
              : item,
          ),
        };
      });

      queryClient.invalidateQueries({ queryKey: ["admin", "bookings"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });

      if (detailBookingIdRef.current === payload.booking_id) {
        try {
          const res = await adminBookingApi.getBookingDetail(payload.booking_id);
          if (res?.data) setDetailBooking(res.data);
        } catch {
          // Bỏ qua lỗi làm mới modal nền
        }
      }
    };

    channel.listen(".booking.updated", handleBookingUpdated);

    return () => {
      channel.stopListening(".booking.updated", handleBookingUpdated);
    };
  }, [queryClient]);

  const handleViewDetail = async (bookingSummary) => {
    setDetailBooking(bookingSummary);
    setIsLoadingDetail(true);
    try {
      const res = await adminBookingApi.getBookingDetail(bookingSummary.id);
      if (res?.data) setDetailBooking(res.data);
    } catch (err) {
      setErrorToast(err?.message || "Không thể tải chi tiết đơn đặt chỗ.");
      setTimeout(() => setErrorToast(null), 4000);
    } finally {
      setIsLoadingDetail(false);
    }
  };

  return (
    <AdminLayout>
      <FloatingToast
        open={Boolean(errorToast)}
        tone="error"
        message={errorToast || ""}
        onClose={() => setErrorToast(null)}
      />

      <div className="space-y-6">
        <div>
          <Typography variant="h1" className="text-2xl sm:text-3xl font-bold text-ink-primary">
            Đơn đặt chỗ & Đối soát
          </Typography>
          <Typography variant="body-sm" className="text-ink-subtle mt-1">
            Tra cứu đơn đặt tour/lưu trú, lịch sử thanh toán và biến động giải ngân ký quỹ.
          </Typography>
        </div>

        <AdminBookingsTable
          bookings={bookings}
          isLoading={isLoading}
          statusFilter={statusFilter}
          onStatusFilterChange={(val) => updateParam("status", val || "all")}
          paymentFilter={paymentFilter}
          onPaymentFilterChange={(val) => updateParam("payment_status", val || "all")}
          searchQuery={searchInput}
          onSearchChange={setSearchInput}
          counts={counts}
          onViewDetail={handleViewDetail}
          pagination={
            <PaginationBar
              meta={meta}
              itemCount={bookings.length}
              itemLabel="đơn đặt chỗ"
              onPageChange={setPage}
              onPerPageChange={setPerPage}
              isLoading={isFetching}
            />
          }
        />
      </div>

      <BookingOversightModal
        key={detailBooking?.id || "closed"}
        booking={detailBooking}
        isLoadingDetail={isLoadingDetail}
        onClose={() => setDetailBooking(null)}
      />
    </AdminLayout>
  );
}
