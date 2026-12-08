import React, { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import ProviderSidebar from "../components/ProviderSidebar";
import { FloatingToastStack } from "../../../components/ui/FloatingToast";
import { useAuth } from "../../../hooks/useAuth";
import { echo } from "../../../lib/echo";
import { formatCurrencyVnd } from "../models/serviceFormModel";

/**
 * Layout dùng chung chuẩn cho toàn bộ các trang của Nhà cung cấp (Provider).
 * Lắng nghe kênh bảo mật `private-provider.{providerId}` cho Kiểm duyệt dịch vụ & Biến động Ví.
 */
export default function ProviderLayout({
  activeTab,
  onSelectTab,
  bookingBadge,
  serviceBadge,
  children,
}) {
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const providerId = user?.provider_profile?.id;
  const [liveToasts, setLiveToasts] = useState([]);

  const dismissToast = useCallback((id) => {
    setLiveToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    if (!providerId) return undefined;

    const channel = echo.private(`provider.${providerId}`);

    const pushToast = (next) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setLiveToasts((prev) => [...prev.slice(-2), { ...next, id }]);
    };

    const handleServiceModeration = (payload) => {
      queryClient.invalidateQueries({ queryKey: ["provider", "services"] });
      if (payload?.action === "approved") {
        pushToast({
          tone: "success",
          title: "Dịch vụ đã được phê duyệt",
          message: `"${payload.service_name || "Dịch vụ"}" hiện đã mở bán công khai.`,
          actionLabel: "Mở danh sách dịch vụ",
          href: "/provider/services",
        });
      } else if (payload?.action === "rejected") {
        pushToast({
          tone: "danger",
          title: "Dịch vụ cần chỉnh sửa lại",
          message: `"${payload.service_name || "Dịch vụ"}": ${payload.rejection_reason || "Vui lòng cập nhật hồ sơ."}`,
          actionLabel: "Chỉnh sửa ngay",
          href: "/provider/services",
        });
      }
    };

    const handleWalletUpdated = (payload) => {
      queryClient.invalidateQueries({ queryKey: ["provider", "wallet"] });
      if (payload?.type === "booking_payment" && Number(payload?.delta || 0) > 0) {
        pushToast({
          tone: "success",
          title: "Ví doanh thu đã giải ngân",
          message: `Cộng ${formatCurrencyVnd(payload.delta)} vào số dư khả dụng (${payload.reference_id || ""}).`,
          actionLabel: "Xem ví doanh thu",
          href: "/provider/wallet",
        });
      }
    };

    const handleKycUpdated = () => {
      refreshUser?.();
    };

    channel.listen(".service.moderation.updated", handleServiceModeration);
    channel.listen(".wallet.balance.updated", handleWalletUpdated);
    channel.listen(".kyc.status.updated", handleKycUpdated);

    return () => {
      channel.stopListening(".service.moderation.updated", handleServiceModeration);
      channel.stopListening(".wallet.balance.updated", handleWalletUpdated);
      channel.stopListening(".kyc.status.updated", handleKycUpdated);
    };
  }, [providerId, queryClient, refreshUser]);

  return (
    <div className="min-h-screen bg-surface-base flex flex-col lg:flex-row">
      <ProviderSidebar
        activeTab={activeTab}
        onSelectTab={onSelectTab}
        bookingBadge={bookingBadge}
        serviceBadge={serviceBadge}
      />

      <main className="flex-1 p-6 sm:p-8 lg:p-10 max-w-7xl w-full mx-auto overflow-y-auto">
        {children}
      </main>

      <FloatingToastStack items={liveToasts} onDismiss={dismissToast} />
    </div>
  );
}
