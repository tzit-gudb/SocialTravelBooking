import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  QrCode,
  CalendarCheck,
  Wallet,
  MessageSquare,
  Sparkles,
  Star,
  Loader2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import ProviderLayout from "../layouts/ProviderLayout";
import Typography from "../../../components/ui/Typography";
import { Skeleton } from "../../../components/ui/Skeleton";
import { useAuth } from "../../../hooks/useAuth";
import { queryKeys } from "../../../lib/queryClient";
import providerDashboardApi from "../services/providerDashboardApi";
import providerBookingApi from "../services/providerBookingApi";
import ProviderMetricChartCard from "../components/ProviderMetricChartCard";
import ProviderBreakdownCard from "../components/ProviderBreakdownCard";
import { formatCurrencyVnd } from "../models/serviceFormModel";

const EMPTY_OVERVIEW = {
  kpis: {
    total_revenue: 0,
    total_bookings_count: 0,
    confirmed_bookings_count: 0,
    actionable_bookings_count: 0,
    pending_bookings_count: 0,
    cancelled_bookings_count: 0,
    total_services_count: 0,
    active_services_count: 0,
    pending_services_count: 0,
    rejected_services_count: 0,
    wallet_available_balance: 0,
    wallet_locked_balance: 0,
    escrow_held_amount: 0,
    paid_withdrawals_count: 0,
    pending_withdrawals_count: 0,
    average_rating: 0,
    total_reviews_count: 0,
    unreplied_reviews_count: 0,
    joined_campaigns_count: 0,
    open_campaigns_count: 0,
  },
  service_breakdown: { tour: 0, hotel: 0, homestay: 0, vehicle: 0 },
  charts: { revenue: null, bookings: null, guests: null, reviews: null },
  recent_bookings: [],
  recent_unreplied_reviews: [],
};

const BOOKING_STATUS_META = {
  pending_payment: { label: "Chờ thanh toán", cls: "bg-slate-100 text-slate-700" },
  confirmed: { label: "Chờ nhận khách", cls: "bg-amber-50 text-amber-800 border border-amber-200" },
  checked_in: { label: "Đang phục vụ", cls: "bg-sky-50 text-sky-700 border border-sky-200" },
  completed: {
    label: "Hoàn thành",
    cls: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  },
  cancelled: { label: "Đã hủy", cls: "bg-rose-50 text-rose-700 border border-rose-200" },
  refunded: { label: "Đã hoàn tiền", cls: "bg-rose-50 text-rose-700 border border-rose-200" },
};

const QUICK_LINKS = [
  {
    label: "Tạo dịch vụ mới",
    to: "/provider/services?create=1",
    icon: Plus,
    primary: true,
  },
  {
    label: "Quét QR Check-in",
    to: "/provider/qr-checkin",
    icon: QrCode,
  },
  {
    label: "Đơn đặt chỗ",
    to: "/provider/bookings",
    icon: CalendarCheck,
  },
  {
    label: "Ví & Rút tiền",
    to: "/provider/wallet",
    icon: Wallet,
  },
  {
    label: "Phản hồi đánh giá",
    to: "/provider/reviews?reply=unreplied",
    icon: MessageSquare,
  },
  {
    label: "Khuyến mãi",
    to: "/provider/campaigns",
    icon: Sparkles,
  },
];

export default function ProviderDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [qrInput, setQrInput] = useState("");
  const [qrFeedback, setQrFeedback] = useState(null);

  const {
    data: overview = EMPTY_OVERVIEW,
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: queryKeys.providerDashboard(),
    queryFn: async () => {
      const res = await providerDashboardApi.getOverview();
      return res?.data || EMPTY_OVERVIEW;
    },
    staleTime: 60 * 1000,
  });

  const checkInMutation = useMutation({
    mutationFn: (code) => providerBookingApi.checkInByQr(code),
    onSuccess: (res) => {
      setQrInput("");
      setQrFeedback({
        type: "success",
        message:
          res?.message ||
          `Đã xác nhận Check-in thành công cho đơn ${res?.data?.booking_code || ""}.`,
      });
      queryClient.invalidateQueries({ queryKey: ["provider", "dashboard"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.providerBadges() });
      queryClient.invalidateQueries({ queryKey: ["provider", "bookings"] });
      queryClient.invalidateQueries({ queryKey: ["provider", "wallet"] });
    },
    onError: (err) => {
      setQrFeedback({
        type: "error",
        message:
          err?.response?.data?.message ||
          err?.message ||
          "Không thể xác nhận mã vé QR. Vui lòng kiểm tra lại mã đơn hoặc trạng thái thanh toán.",
      });
    },
  });

  const handleQuickQrCheckIn = (e) => {
    e.preventDefault();
    const cleaned = qrInput.trim();
    if (!cleaned) return;
    setQrFeedback(null);
    checkInMutation.mutate(cleaned);
  };

  const kpis = overview.kpis || EMPTY_OVERVIEW.kpis;
  const charts = overview.charts || EMPTY_OVERVIEW.charts;
  const businessName = user?.provider_profile?.business_name || user?.name || "Đối tác lữ hành";

  return (
    <ProviderLayout>
      <div className="space-y-8">
        {/* Header & Thanh lối tắt nhanh */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <Typography variant="h1">Chào mừng trở lại, {businessName}</Typography>
              <Typography variant="body-sm" className="text-ink-subtle mt-1">
                Tổng quan toàn diện về doanh thu, lượng đơn đặt chỗ, dịch vụ, ví quyết toán, đánh
                giá khách hàng và chương trình khuyến mãi.
              </Typography>
            </div>

            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="self-start sm:self-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-border-subtle bg-surface-elevated hover:bg-slate-50 text-xs font-semibold text-ink-body transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} />
              <span>Làm mới số liệu</span>
            </button>
          </div>

          {/* Lối tắt chuyển hướng nhanh */}
          <div className="flex flex-wrap items-center gap-2">
            {QUICK_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    item.primary
                      ? "bg-brand-primary hover:bg-brand-hover text-white"
                      : "bg-surface-elevated border border-border-subtle text-ink-body hover:border-brand-primary/40 hover:text-brand-primary hover:bg-brand-subtle/40"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* 1. Lưới 6 chỉ số KPI cốt lõi (bấm để đi thẳng vào từng phân hệ) */}
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-28" rounded="rounded-xl" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border border-border-subtle rounded-xl bg-surface-elevated divide-y sm:divide-y-0 sm:divide-x divide-border-subtle overflow-hidden">
            <div
              onClick={() => navigate("/provider/wallet")}
              className="p-5 cursor-pointer hover:bg-slate-50/80 transition-colors group border-b border-border-subtle"
            >
              <Typography variant="caption" className="block mb-1 group-hover:text-brand-primary">
                Tổng doanh thu hợp lệ (GMV)
              </Typography>
              <Typography variant="h2" className="text-emerald-700 font-bold tabular-nums">
                {formatCurrencyVnd(kpis.total_revenue || 0)}
              </Typography>
              <Typography variant="caption" className="text-ink-subtle mt-1 block">
                {kpis.confirmed_bookings_count || 0} đơn đã xác nhận / hoàn thành
              </Typography>
            </div>

            <div
              onClick={() => navigate("/provider/bookings")}
              className="p-5 cursor-pointer hover:bg-slate-50/80 transition-colors group border-b border-border-subtle"
            >
              <Typography variant="caption" className="block mb-1 group-hover:text-brand-primary">
                Đơn đặt chỗ của khách
              </Typography>
              <Typography variant="h1" className="text-ink-primary tabular-nums">
                {String(kpis.total_bookings_count || 0).padStart(2, "0")}
              </Typography>
              <Typography variant="caption" className="mt-1 block">
                <span className="text-amber-600 font-semibold">
                  {kpis.actionable_bookings_count || 0} cần phục vụ
                </span>{" "}
                <span className="text-ink-subtle">
                  • {kpis.cancelled_bookings_count || 0} đã hủy
                </span>
              </Typography>
            </div>

            <div
              onClick={() => navigate("/provider/services")}
              className="p-5 cursor-pointer hover:bg-slate-50/80 transition-colors group border-b border-border-subtle"
            >
              <Typography variant="caption" className="block mb-1 group-hover:text-brand-primary">
                Dịch vụ đang mở bán
              </Typography>
              <Typography variant="h1" className="text-brand-primary tabular-nums">
                {String(kpis.active_services_count || 0).padStart(2, "0")}
                <span className="text-sm font-medium text-ink-subtle ml-1.5">
                  / {kpis.total_services_count || 0}
                </span>
              </Typography>
              <Typography variant="caption" className="mt-1 block">
                <span className="text-amber-600 font-medium">
                  {kpis.pending_services_count || 0} chờ duyệt
                </span>
                {kpis.rejected_services_count > 0 ? (
                  <span className="text-rose-600 font-medium">
                    {" "}
                    • {kpis.rejected_services_count} cần sửa
                  </span>
                ) : null}
              </Typography>
            </div>

            <div
              onClick={() => navigate("/provider/wallet")}
              className="p-5 cursor-pointer hover:bg-slate-50/80 transition-colors group"
            >
              <Typography variant="caption" className="block mb-1 group-hover:text-brand-primary">
                Ví doanh thu khả dụng
              </Typography>
              <Typography variant="h2" className="text-teal-700 font-bold tabular-nums">
                {formatCurrencyVnd(kpis.wallet_available_balance || 0)}
              </Typography>
              <Typography variant="caption" className="text-ink-subtle mt-1 block">
                Escrow giữ: {formatCurrencyVnd(kpis.escrow_held_amount || 0)}
                {kpis.paid_withdrawals_count > 0 ? (
                  <span className="text-emerald-700 font-semibold">
                    {" "}
                    • {kpis.paid_withdrawals_count} lệnh chờ xác nhận
                  </span>
                ) : null}
              </Typography>
            </div>

            <div
              onClick={() => navigate("/provider/reviews")}
              className="p-5 cursor-pointer hover:bg-slate-50/80 transition-colors group"
            >
              <Typography variant="caption" className="block mb-1 group-hover:text-brand-primary">
                Đánh giá từ du khách
              </Typography>
              <div className="flex items-baseline gap-2">
                <Typography variant="h1" className="text-ink-primary tabular-nums">
                  {Number(kpis.average_rating || 0).toFixed(1)}
                </Typography>
                <Star className="w-5 h-5 text-orange-500 fill-orange-500" />
                <span className="text-xs text-ink-subtle">
                  ({kpis.total_reviews_count || 0} nhận xét)
                </span>
              </div>
              <Typography variant="caption" className="mt-1 block">
                <span
                  className={
                    kpis.unreplied_reviews_count > 0
                      ? "text-amber-600 font-semibold"
                      : "text-emerald-700"
                  }
                >
                  {kpis.unreplied_reviews_count || 0} đánh giá chưa phản hồi
                </span>
              </Typography>
            </div>

            <div
              onClick={() => navigate("/provider/campaigns")}
              className="p-5 cursor-pointer hover:bg-slate-50/80 transition-colors group"
            >
              <Typography variant="caption" className="block mb-1 group-hover:text-brand-primary">
                Chương trình khuyến mãi
              </Typography>
              <Typography variant="h1" className="text-orange-600 tabular-nums">
                {String(kpis.joined_campaigns_count || 0).padStart(2, "0")}
              </Typography>
              <Typography variant="caption" className="text-ink-subtle mt-1 block">
                Đang tham gia • {kpis.open_campaigns_count || 0} chiến dịch đang mở trên sàn
              </Typography>
            </div>
          </div>
        )}

        {/* 2. Hệ thống 4 Biểu đồ Biến động (Bộ lọc Ngày / Tháng / Năm độc lập) */}
        <div className="space-y-3">
          <div>
            <Typography variant="h2" className="text-lg sm:text-xl font-bold text-ink-primary">
              Biểu đồ Kinh doanh & Tăng trưởng của cơ sở
            </Typography>
            <Typography variant="caption" className="text-ink-subtle">
              Tùy chỉnh bộ lọc 7 ngày, Ngày trong tháng, 12 tháng hoặc 5 năm trên từng biểu đồ để
              đối chiếu so với kỳ trước.
            </Typography>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <ProviderMetricChartCard
              metric="revenue"
              title="Biểu đồ Doanh thu (GMV)"
              subtitle="Tổng giá trị đơn đặt chỗ hợp lệ theo thời gian"
              isCurrency={true}
              accentColor="bg-emerald-600"
              accentHover="group-hover:bg-emerald-700"
              initialData={charts.revenue}
            />

            <ProviderMetricChartCard
              metric="bookings"
              title="Biểu đồ Lượng đơn đặt chỗ"
              subtitle="Tổng số đơn khách đặt dịch vụ phát sinh"
              unit="đơn"
              accentColor="bg-brand-primary"
              accentHover="group-hover:bg-brand-hover"
              initialData={charts.bookings}
            />

            <ProviderMetricChartCard
              metric="guests"
              title="Biểu đồ Lượt khách / Số lượng phục vụ"
              subtitle="Tổng số lượng khách / phòng / xe theo đơn xác nhận"
              unit="lượt"
              accentColor="bg-teal-600"
              accentHover="group-hover:bg-teal-700"
              initialData={charts.guests}
            />

            <ProviderMetricChartCard
              metric="reviews"
              title="Biểu đồ Đánh giá mới nhận được"
              subtitle="Lượng phản hồi thực tế từ du khách sau chuyến đi"
              unit="đánh giá"
              accentColor="bg-orange-500"
              accentHover="group-hover:bg-orange-600"
              initialData={charts.reviews}
            />
          </div>
        </div>

        {/* 3. Cơ cấu Dịch vụ & Trạng thái Đơn hàng */}
        <ProviderBreakdownCard serviceBreakdown={overview.service_breakdown} kpis={kpis} />

        {/* 4. Check-in nhanh QR (gọi API thật) + 2 Danh sách tác nghiệp gần đây */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Cột 1: Đối soát Check-in QR nhanh */}
          <div className="bg-surface-elevated border border-border-subtle rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Typography variant="h3" className="text-base font-bold text-ink-primary">
                  Xác nhận Check-in nhanh
                </Typography>
                <Link
                  to="/provider/qr-checkin"
                  className="text-xs font-semibold text-brand-primary hover:underline"
                >
                  Mở camera QR
                </Link>
              </div>
              <Typography variant="caption" className="text-ink-subtle block">
                Nhập mã đơn hoặc dán chuỗi QR khách cung cấp để xác nhận Check-in và giải ngân cọc
                Escrow vào ví doanh thu ngay lập tức.
              </Typography>

              <form onSubmit={handleQuickQrCheckIn} className="space-y-3 pt-1">
                <input
                  type="text"
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value)}
                  placeholder="Nhập mã vé STB-... hoặc chuỗi QR"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-border-subtle bg-surface-base text-ink-primary focus:outline-hidden focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary font-mono"
                />
                <button
                  type="submit"
                  disabled={checkInMutation.isPending || !qrInput.trim()}
                  className="w-full py-2.5 px-4 rounded-lg bg-brand-primary hover:bg-brand-hover text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  {checkInMutation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <QrCode className="w-4 h-4" />
                  )}
                  <span>Xác nhận Check-in</span>
                </button>
              </form>

              {qrFeedback && (
                <div
                  className={`p-3 rounded-lg text-xs flex items-start gap-2 ${
                    qrFeedback.type === "success"
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : "bg-rose-50 text-rose-800 border border-rose-200"
                  }`}
                >
                  {qrFeedback.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{qrFeedback.message}</span>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-border-subtle flex items-center justify-between text-xs text-ink-subtle">
              <span>Đang chờ phục vụ:</span>
              <Link
                to="/provider/bookings?status=confirmed"
                className="font-bold text-amber-700 hover:underline"
              >
                {kpis.actionable_bookings_count || 0} đơn đặt chỗ
              </Link>
            </div>
          </div>

          {/* Cột 2: Đơn đặt chỗ cần xử lý / gần đây */}
          <div className="bg-surface-elevated border border-border-subtle rounded-xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between">
              <Typography variant="h3" className="text-base font-bold text-ink-primary">
                Đơn đặt chỗ gần đây
              </Typography>
              <Link
                to="/provider/bookings"
                className="text-xs font-semibold text-brand-primary hover:underline"
              >
                Xem tất cả
              </Link>
            </div>

            <div className="divide-y divide-border-subtle flex-1">
              {isLoading ? (
                <div className="p-5 space-y-3">
                  <Skeleton className="h-12 w-full" rounded="rounded-lg" />
                  <Skeleton className="h-12 w-full" rounded="rounded-lg" />
                  <Skeleton className="h-12 w-full" rounded="rounded-lg" />
                </div>
              ) : overview.recent_bookings.length === 0 ? (
                <div className="p-6 text-center text-xs text-ink-subtle">
                  Chưa phát sinh đơn đặt chỗ nào cho cơ sở của bạn.
                </div>
              ) : (
                overview.recent_bookings.map((b) => {
                  const st = BOOKING_STATUS_META[b.status] || {
                    label: b.status,
                    cls: "bg-slate-100 text-slate-700",
                  };
                  return (
                    <div
                      key={b.id}
                      onClick={() => navigate(`/provider/bookings?q=${b.booking_code}`)}
                      className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-ink-primary">
                            {b.booking_code}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${st.cls}`}
                          >
                            {st.label}
                          </span>
                        </div>
                        <div className="text-xs font-medium text-ink-body truncate mt-0.5">
                          {b.contact_name} • {b.service_name}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold text-emerald-700 tabular-nums">
                          {formatCurrencyVnd(b.total_amount)}
                        </div>
                        {b.start_date && (
                          <div className="text-[11px] text-ink-subtle">{b.start_date}</div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Cột 3: Đánh giá mới nhất chưa phản hồi */}
          <div className="bg-surface-elevated border border-border-subtle rounded-xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between">
              <Typography variant="h3" className="text-base font-bold text-ink-primary">
                Đánh giá chưa phản hồi
              </Typography>
              <Link
                to="/provider/reviews?reply=unreplied"
                className="text-xs font-semibold text-brand-primary hover:underline"
              >
                Phản hồi ngay
              </Link>
            </div>

            <div className="divide-y divide-border-subtle flex-1">
              {isLoading ? (
                <div className="p-5 space-y-3">
                  <Skeleton className="h-12 w-full" rounded="rounded-lg" />
                  <Skeleton className="h-12 w-full" rounded="rounded-lg" />
                  <Skeleton className="h-12 w-full" rounded="rounded-lg" />
                </div>
              ) : overview.recent_unreplied_reviews.length === 0 ? (
                <div className="p-6 text-center text-xs text-ink-subtle">
                  Tuyệt vời! Bạn đã phản hồi tất cả đánh giá của du khách.
                </div>
              ) : (
                overview.recent_unreplied_reviews.map((rev) => {
                  const score = rev.ai_overall_score ?? rev.rating;
                  return (
                    <div
                      key={rev.id}
                      onClick={() => navigate("/provider/reviews?reply=unreplied")}
                      className="px-5 py-3.5 hover:bg-slate-50 cursor-pointer transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-ink-primary truncate">
                          {rev.reviewer_name}
                        </span>
                        {score !== null && score !== undefined && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 text-[11px] font-bold shrink-0">
                            <Star className="w-3 h-3 fill-orange-500 text-orange-500" />
                            {Number(score).toFixed(1)}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-brand-primary font-medium truncate">
                        {rev.service_name}
                      </div>
                      {rev.content && (
                        <p className="text-xs text-ink-subtle line-clamp-2">{rev.content}</p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </ProviderLayout>
  );
}
