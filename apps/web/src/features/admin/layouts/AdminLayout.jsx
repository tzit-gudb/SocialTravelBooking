import React, { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import AdminSidebar from "../components/AdminSidebar";
import { FloatingToastStack } from "../../../components/ui/FloatingToast";
import { echo } from "../../../lib/echo";
import { formatCurrencyVnd } from "../../provider/models/serviceFormModel";

/**
 * Layout dùng chung cho toàn bộ các trang Quản trị viên (Admin).
 * Lắng nghe kênh bảo mật `private-admin.operations` cho Rút tiền, KYC, Kiểm duyệt dịch vụ & Báo cáo vi phạm.
 */
export default function AdminLayout({ children, pendingCount }) {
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

    const handleWithdrawalEvent = (payload) => {
      window.dispatchEvent(new CustomEvent("stb:withdrawal-updated", { detail: payload }));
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
      window.dispatchEvent(new CustomEvent("stb:kyc-updated", { detail: payload }));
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

    const handleContentReportEvent = (payload) => {
      window.dispatchEvent(new CustomEvent("stb:report-updated", { detail: payload }));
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

    channel.listen(".withdrawal.updated", handleWithdrawalEvent);
    channel.listen(".kyc.status.updated", handleKycEvent);
    channel.listen(".service.moderation.updated", handleServiceModerationEvent);
    channel.listen(".content.report.created", handleContentReportEvent);

    return () => {
      channel.stopListening(".withdrawal.updated", handleWithdrawalEvent);
      channel.stopListening(".kyc.status.updated", handleKycEvent);
      channel.stopListening(".service.moderation.updated", handleServiceModerationEvent);
      channel.stopListening(".content.report.created", handleContentReportEvent);
    };
  }, [queryClient]);

  return (
    <div className="min-h-screen bg-surface-base flex flex-col lg:flex-row">
      <AdminSidebar pendingCount={pendingCount} />

      <main className="flex-1 p-6 sm:p-8 lg:p-10 max-w-7xl w-full mx-auto overflow-y-auto">
        {children}
      </main>

      <FloatingToastStack items={liveAlerts} onDismiss={dismissAlert} />
    </div>
  );
}
