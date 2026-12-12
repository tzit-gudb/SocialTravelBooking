import React, {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { Outlet } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import AdminSidebar from "../components/AdminSidebar";
import { FloatingToastStack } from "../../../components/ui/FloatingToast";
import Skeleton from "../../../components/ui/Skeleton";
import { echo } from "../../../lib/echo";
import { queryKeys } from "../../../lib/queryClient";
import { formatCurrencyVnd } from "../../provider/models/serviceFormModel";

const InsideAdminLayoutContext = createContext(false);

function MainContentFallback() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="space-y-2">
        <Skeleton className="h-7 w-64 rounded-lg" />
        <Skeleton className="h-4 w-96 rounded-md" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
      </div>
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}

/**
 * Layout bền vững (Persistent Layout) cho toàn bộ các trang Quản trị viên (Admin).
 * Khi dùng qua Nested Route (<Outlet />), Sidebar và kết nối Reverb giữ nguyên xuyên suốt,
 * không bao giờ unmount hay nhấp nháy khi chuyển tab.
 */
export default function AdminLayout({ children, pendingCount }) {
  const isAlreadyInsideLayout = useContext(InsideAdminLayoutContext);

  if (isAlreadyInsideLayout) {
    return <>{children}</>;
  }

  return <AdminLayoutShell pendingCount={pendingCount}>{children}</AdminLayoutShell>;
}

function AdminLayoutShell({ children, pendingCount }) {
  const queryClient = useQueryClient();
  const [liveAlerts, setLiveAlerts] = useState([]);

  const dismissAlert = useCallback((id) => {
    setLiveAlerts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    const channel = echo.private("admin.operations");

    const pushAlert = (nextAlert) => {
      if (!nextAlert) return;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setLiveAlerts((prev) => [...prev.slice(-2), { ...nextAlert, id }]);
    };

    const patchBadge = (key, count) => {
      if (count === undefined || count === null) return;
      queryClient.setQueryData(queryKeys.adminBadges(), (prev) => ({
        ...(prev || {}),
        [key]: Number(count),
      }));
    };

    const handleWithdrawalEvent = (payload) => {
      patchBadge("pending_withdrawals", payload?.actionable_count);
      window.dispatchEvent(new CustomEvent("stb:withdrawal-updated", { detail: payload }));
      queryClient.invalidateQueries({ queryKey: queryKeys.adminBadges() });
      queryClient.invalidateQueries({ queryKey: ["admin", "withdrawals"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });

      if (!payload?.request_code) return;

      if (payload.action === "created") {
        pushAlert({
          tone: "info",
          title: "Yêu cầu rút tiền mới",
          message: `${payload.provider_name || "Nhà cung cấp"} yêu cầu rút ${formatCurrencyVnd(payload.amount || 0)} (${payload.request_code}).`,
          actionLabel: "Xem lệnh rút tiền",
          href: "/admin/withdrawals",
        });
      } else if (payload.action === "disputed") {
        pushAlert({
          tone: "danger",
          title: "Đối tác báo chưa nhận tiền",
          message: `${payload.provider_name || "Nhà cung cấp"} gửi phản hồi cho lệnh ${payload.request_code}.`,
          actionLabel: "Kiểm tra ngay",
          href: "/admin/withdrawals",
        });
      } else if (payload.action === "completed") {
        pushAlert({
          tone: "success",
          title: "Hoàn tất đối soát rút tiền",
          message: `${payload.provider_name || "Nhà cung cấp"} đã xác nhận nhận ${formatCurrencyVnd(payload.amount || 0)}.`,
          actionLabel: "Mở lịch sử rút tiền",
          href: "/admin/withdrawals",
        });
      }
    };

    const handleKycEvent = (payload) => {
      patchBadge("pending_kyc", payload?.pending_count);
      window.dispatchEvent(new CustomEvent("stb:kyc-updated", { detail: payload }));
      queryClient.invalidateQueries({ queryKey: queryKeys.adminBadges() });
      queryClient.invalidateQueries({ queryKey: ["admin", "kyc"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });

      if (payload?.action === "submitted") {
        pushAlert({
          tone: "info",
          title: "Hồ sơ đối tác mới chờ duyệt",
          message: `${payload.business_name || "Nhà cung cấp mới"} vừa gửi hồ sơ pháp lý.`,
          actionLabel: "Thẩm định hồ sơ",
          href: "/admin/providers?status=pending",
        });
      }
    };

    const handleServiceModerationEvent = (payload) => {
      patchBadge("pending_services", payload?.pending_count);
      queryClient.invalidateQueries({ queryKey: queryKeys.adminBadges() });
      queryClient.invalidateQueries({ queryKey: ["admin", "services"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });

      if (payload?.action === "submitted") {
        pushAlert({
          tone: "info",
          title: "Dịch vụ mới gửi kiểm duyệt",
          message: `"${payload.service_name || "Dịch vụ"}" đang chờ phê duyệt mở bán.`,
          actionLabel: "Xem dịch vụ",
          href: "/admin/services?status=pending_review&type=all",
        });
      }
    };

    const handleContentReportCreated = (payload) => {
      patchBadge("pending_reports", payload?.pending_count);
      window.dispatchEvent(new CustomEvent("stb:report-updated", { detail: payload }));
      queryClient.invalidateQueries({ queryKey: queryKeys.adminBadges() });
      queryClient.invalidateQueries({ queryKey: ["admin", "reports"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });

      pushAlert({
        tone: "warning",
        title: "Báo cáo nội dung mới",
        message: `${payload?.reason || "Nội dung cộng đồng cần kiểm duyệt"} (#${payload?.target_id || ""}).`,
        actionLabel: "Mở hàng đợi kiểm duyệt",
        href: "/admin/reports?status=pending&type=all",
      });
    };

    const handleContentReportUpdated = (payload) => {
      patchBadge("pending_reports", payload?.pending_count);
      queryClient.invalidateQueries({ queryKey: queryKeys.adminBadges() });
      queryClient.invalidateQueries({ queryKey: ["admin", "reports"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
    };

    const handleBookingUpdated = () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.adminBadges() });
      queryClient.invalidateQueries({ queryKey: ["admin", "bookings"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
    };

    const handleCampaignUpdated = () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "campaigns"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
    };

    channel.listen(".withdrawal.updated", handleWithdrawalEvent);
    channel.listen(".kyc.status.updated", handleKycEvent);
    channel.listen(".service.moderation.updated", handleServiceModerationEvent);
    channel.listen(".content.report.created", handleContentReportCreated);
    channel.listen(".content.report.updated", handleContentReportUpdated);
    channel.listen(".booking.updated", handleBookingUpdated);
    channel.listen(".campaign.updated", handleCampaignUpdated);

    return () => {
      channel.stopListening(".withdrawal.updated", handleWithdrawalEvent);
      channel.stopListening(".kyc.status.updated", handleKycEvent);
      channel.stopListening(".service.moderation.updated", handleServiceModerationEvent);
      channel.stopListening(".content.report.created", handleContentReportCreated);
      channel.stopListening(".content.report.updated", handleContentReportUpdated);
      channel.stopListening(".booking.updated", handleBookingUpdated);
      channel.stopListening(".campaign.updated", handleCampaignUpdated);
    };
  }, [queryClient]);

  return (
    <InsideAdminLayoutContext.Provider value={true}>
      <div className="min-h-screen bg-surface-base flex flex-col lg:flex-row">
        <AdminSidebar pendingCount={pendingCount} />

        <main className="flex-1 p-6 sm:p-8 lg:p-10 max-w-7xl w-full mx-auto overflow-y-auto">
          <Suspense fallback={<MainContentFallback />}>{children ?? <Outlet />}</Suspense>
        </main>

        <FloatingToastStack items={liveAlerts} onDismiss={dismissAlert} />
      </div>
    </InsideAdminLayoutContext.Provider>
  );
}
