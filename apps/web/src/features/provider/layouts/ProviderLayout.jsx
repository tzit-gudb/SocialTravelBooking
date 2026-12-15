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
import ProviderSidebar from "../components/ProviderSidebar";
import { FloatingToastStack } from "../../../components/ui/FloatingToast";
import Skeleton from "../../../components/ui/Skeleton";
import { useAuth } from "../../../hooks/useAuth";
import { echo } from "../../../lib/echo";
import { queryKeys } from "../../../lib/queryClient";
import { formatCurrencyVnd } from "../models/serviceFormModel";

const InsideProviderLayoutContext = createContext(false);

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
 * Layout bền vững (Persistent Layout) cho toàn bộ các trang của Nhà cung cấp (Provider).
 * Lắng nghe trọn bộ sự kiện Realtime trên `private-provider.{providerId}` và `campaigns.updates`
 * để cập nhật tức thì Badge Sidebar, Dashboard, Đơn hàng, Ví, Đánh giá & Khuyến mãi.
 */
export default function ProviderLayout({ activeTab, onSelectTab, children }) {
  const isAlreadyInsideLayout = useContext(InsideProviderLayoutContext);

  if (isAlreadyInsideLayout) {
    return <>{children}</>;
  }

  return (
    <ProviderLayoutShell activeTab={activeTab} onSelectTab={onSelectTab}>
      {children}
    </ProviderLayoutShell>
  );
}

function ProviderLayoutShell({ activeTab, onSelectTab, children }) {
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
    const campaignChannel = echo.channel("campaigns.updates");

    const pushToast = (next) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setLiveToasts((prev) => [...prev.slice(-2), { ...next, id }]);
    };

    const refreshSummary = () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.providerBadges() });
      queryClient.invalidateQueries({ queryKey: ["provider", "dashboard"] });
    };

    const handleServiceModeration = (payload) => {
      refreshSummary();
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

    const handleBookingUpdated = (payload) => {
      refreshSummary();
      queryClient.invalidateQueries({ queryKey: ["provider", "bookings"] });
      queryClient.invalidateQueries({ queryKey: ["provider", "wallet"] });

      if (payload?.action === "confirmed" || payload?.action === "created") {
        pushToast({
          tone: "info",
          title: "Có đơn đặt chỗ mới",
          message: `Đơn ${payload.booking_code || ""} vừa được xác nhận trên hệ thống.`,
          actionLabel: "Xem đơn đặt chỗ",
          href: "/provider/bookings",
        });
      } else if (payload?.action === "checkout_requested") {
        pushToast({
          tone: "warning",
          title: "Khách yêu cầu kết thúc chuyến đi",
          message: `Đơn ${payload.booking_code || ""} đang chờ bạn xác nhận hoàn thành.`,
          actionLabel: "Xác nhận ngay",
          href: "/provider/bookings",
        });
      }
    };

    const handleWalletUpdated = (payload) => {
      refreshSummary();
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

    const handleWithdrawalUpdated = (payload) => {
      refreshSummary();
      queryClient.invalidateQueries({ queryKey: ["provider", "wallet"] });
      if (payload?.action === "paid") {
        pushToast({
          tone: "success",
          title: "Admin đã chuyển khoản lệnh rút tiền",
          message: `Lệnh ${payload.request_code || ""} (${formatCurrencyVnd(payload.amount || 0)}) đang chờ bạn xác nhận đã nhận tiền.`,
          actionLabel: "Xác nhận ngay",
          href: "/provider/wallet",
        });
      } else if (payload?.action === "rejected") {
        pushToast({
          tone: "danger",
          title: "Lệnh rút tiền bị từ chối",
          message: `Lệnh ${payload.request_code || ""} đã được hoàn tiền lại về số dư khả dụng.`,
          actionLabel: "Xem chi tiết",
          href: "/provider/wallet",
        });
      }
    };

    const handleReviewUpdated = (payload) => {
      refreshSummary();
      queryClient.invalidateQueries({ queryKey: ["provider", "reviews"] });
      if (payload?.action === "created") {
        pushToast({
          tone: "info",
          title: "Có đánh giá mới từ du khách",
          message: "Một du khách vừa gửi nhận xét mới cho dịch vụ của bạn.",
          actionLabel: "Xem & phản hồi",
          href: "/provider/reviews",
        });
      }
    };

    const handleKycUpdated = () => {
      refreshUser?.();
      refreshSummary();
    };

    const handleCampaignUpdated = (payload) => {
      if (payload?.open_count !== undefined && payload?.open_count !== null) {
        queryClient.setQueryData(queryKeys.providerBadges(), (prev) => ({
          ...(prev || {}),
          open_campaigns: Number(payload.open_count),
        }));
      }
      refreshSummary();
      queryClient.invalidateQueries({ queryKey: queryKeys.providerCampaigns() });
    };

    const handleChatMessageSent = (payload) => {
      if (payload?.provider_unread_total !== undefined && payload?.provider_unread_total !== null) {
        queryClient.setQueryData(queryKeys.providerBadges(), (prev) => ({
          ...(prev || {}),
          unread_messages: Number(payload.provider_unread_total),
        }));
      }
      queryClient.invalidateQueries({ queryKey: ["provider", "conversations"] });
      if (
        payload?.message?.sender_role === "tourist" &&
        !window.location.pathname.startsWith("/provider/messages")
      ) {
        pushToast({
          tone: "info",
          title: `Tin nhắn mới từ ${payload.message.sender_name || "du khách"}`,
          message: payload.message.content || "Khách hàng vừa gửi tin nhắn cho bạn.",
          actionLabel: "Mở hộp thư",
          href: "/provider/messages",
        });
      }
    };

    channel.listen(".service.moderation.updated", handleServiceModeration);
    channel.listen(".booking.updated", handleBookingUpdated);
    channel.listen(".wallet.balance.updated", handleWalletUpdated);
    channel.listen(".withdrawal.updated", handleWithdrawalUpdated);
    channel.listen(".review.updated", handleReviewUpdated);
    channel.listen(".kyc.status.updated", handleKycUpdated);
    channel.listen(".chat.message.sent", handleChatMessageSent);
    campaignChannel.listen(".campaign.updated", handleCampaignUpdated);

    return () => {
      channel.stopListening(".service.moderation.updated", handleServiceModeration);
      channel.stopListening(".booking.updated", handleBookingUpdated);
      channel.stopListening(".wallet.balance.updated", handleWalletUpdated);
      channel.stopListening(".withdrawal.updated", handleWithdrawalUpdated);
      channel.stopListening(".review.updated", handleReviewUpdated);
      channel.stopListening(".kyc.status.updated", handleKycUpdated);
      channel.stopListening(".chat.message.sent", handleChatMessageSent);
      campaignChannel.stopListening(".campaign.updated", handleCampaignUpdated);
    };
  }, [providerId, queryClient, refreshUser]);

  return (
    <InsideProviderLayoutContext.Provider value={true}>
      <div className="min-h-screen bg-surface-base flex flex-col lg:flex-row">
        <ProviderSidebar activeTab={activeTab} onSelectTab={onSelectTab} />

        <main className="flex-1 p-6 sm:p-8 lg:p-10 max-w-7xl w-full mx-auto overflow-y-auto">
          <Suspense fallback={<MainContentFallback />}>{children ?? <Outlet />}</Suspense>
        </main>

        <FloatingToastStack items={liveToasts} onDismiss={dismissToast} />
      </div>
    </InsideProviderLayoutContext.Provider>
  );
}
