import React, { useState, useEffect } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard,
  Compass,
  CalendarCheck,
  QrCode,
  Wallet,
  MessageSquare,
  MessageCircle,
  LogOut,
  Menu,
  X,
  BadgeCheck,
  Settings,
  Sparkles,
} from "lucide-react";
import Typography from "../../../components/ui/Typography";
import { useAuth } from "../../../hooks/useAuth";
import { queryKeys } from "../../../lib/queryClient";
import providerDashboardApi from "../services/providerDashboardApi";

const PROVIDER_NAV_LINKS = [
  {
    id: "dashboard",
    label: "Bảng điều hành đối tác",
    path: "/provider/dashboard",
    icon: LayoutDashboard,
  },
  {
    id: "services",
    label: "Quản lý dịch vụ",
    path: "/provider/services",
    icon: Compass,
    badgeKey: "total_services",
    badgeTone: "neutral",
  },
  {
    id: "campaigns",
    label: "Chương trình khuyến mãi",
    path: "/provider/campaigns",
    icon: Sparkles,
    badgeKey: "open_campaigns",
    badgeTone: "orange",
  },
  {
    id: "bookings",
    label: "Đơn đặt chỗ của khách",
    path: "/provider/bookings",
    icon: CalendarCheck,
    badgeKey: "actionable_bookings",
    badgeTone: "amber",
  },
  {
    id: "qr-checkin",
    label: "Đối soát vé QR Check-in",
    path: "/provider/qr-checkin",
    icon: QrCode,
  },
  {
    id: "wallet",
    label: "Ví doanh thu & Quyết toán",
    path: "/provider/wallet",
    icon: Wallet,
    badgeKey: "paid_withdrawals",
    badgeTone: "emerald",
  },
  {
    id: "reviews",
    label: "Đánh giá từ du khách",
    path: "/provider/reviews",
    icon: MessageSquare,
    badgeKey: "unreplied_reviews",
    badgeTone: "amber",
  },
  {
    id: "messages",
    label: "Tin nhắn khách hàng",
    path: "/provider/messages",
    icon: MessageCircle,
    badgeKey: "unread_messages",
    badgeTone: "orange",
  },
  {
    id: "profile",
    label: "Cài đặt hồ sơ",
    path: "/provider/profile",
    icon: Settings,
  },
];

export default function ProviderSidebar({ activeTab, onSelectTab }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const isApprovedProvider = user?.provider_profile?.status === "approved";

  // Nạp toàn bộ số lượng badge thật từ backend & đồng bộ tức thời qua Reverb trong ProviderLayout
  const { data: badges = {} } = useQuery({
    queryKey: queryKeys.providerBadges(),
    queryFn: async () => {
      const res = await providerDashboardApi.getBadges();
      return res?.data || {};
    },
    enabled: Boolean(user?.provider_profile?.id && isApprovedProvider),
    staleTime: 30 * 1000,
  });

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      navigate("/auth", { replace: true });
    }
  };

  const businessName = user?.provider_profile?.business_name || user?.name || "Cơ sở Đối tác";

  const isLinkActive = (item) => {
    const current = location.pathname;
    if (activeTab) {
      if (item.id === "dashboard" && activeTab === "overview") return true;
      if (item.id === activeTab) return true;
    }
    if (item.id === "dashboard") {
      return (
        current === "/provider" || current === "/provider/" || current === "/provider/dashboard"
      );
    }
    return current.startsWith(item.path);
  };

  const resolveBadgeClasses = (item, active) => {
    if (item.badgeTone === "amber") {
      return active ? "bg-amber-500 text-white" : "bg-amber-100 text-amber-800";
    }
    if (item.badgeTone === "orange") {
      return active ? "bg-orange-500 text-white" : "bg-orange-100 text-orange-700";
    }
    if (item.badgeTone === "emerald") {
      return active ? "bg-emerald-600 text-white" : "bg-emerald-100 text-emerald-700";
    }
    return active
      ? "bg-brand-primary text-white"
      : "bg-surface-elevated border border-border-subtle text-ink-primary";
  };

  const renderNavContent = () => (
    <div className="flex flex-col h-full justify-between">
      <div>
        {/* 1. Header Thương hiệu cơ sở & Vai trò */}
        <div className="px-6 py-5 border-b border-border-subtle flex items-center justify-between">
          <Link to="/provider/dashboard" className="flex items-center gap-3 group min-w-0">
            <div className="w-9 h-9 rounded-xl bg-brand-primary text-white flex items-center justify-center shrink-0 shadow-xs group-hover:bg-brand-hover transition-colors">
              <Compass className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <Typography
                variant="h3"
                className="text-sm sm:text-base font-bold text-ink-primary truncate leading-tight group-hover:text-brand-primary transition-colors"
                title={businessName}
              >
                {businessName}
              </Typography>
              <div className="flex items-center gap-1 mt-0.5">
                <BadgeCheck className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                <span className="text-[11px] font-semibold text-brand-hover truncate">
                  Đối tác lữ hành
                </span>
              </div>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-ink-subtle hover:text-ink-primary hover:bg-slate-100"
            aria-label="Đóng menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2. Danh mục Menu điều hướng */}
        <nav className="p-3 space-y-1">
          <span className="px-3 text-[11px] font-bold uppercase tracking-wider text-ink-subtle block mb-1">
            Quản trị dịch vụ
          </span>

          {PROVIDER_NAV_LINKS.map((item) => {
            const Icon = item.icon;
            const active = isLinkActive(item);
            const badgeCount = item.badgeKey ? Number(badges?.[item.badgeKey] ?? 0) : 0;

            return (
              <Link
                key={item.id}
                to={item.path}
                onClick={() => {
                  if (onSelectTab) {
                    onSelectTab(item.id === "dashboard" ? "overview" : item.id);
                  }
                }}
                className={`w-full px-3.5 py-2.5 rounded-xl flex items-center justify-between text-sm transition-all cursor-pointer text-left ${
                  active
                    ? "bg-brand-light/70 text-brand-hover font-bold shadow-xs border border-brand-primary/20"
                    : "text-ink-body hover:bg-slate-100/80 hover:text-ink-primary font-medium"
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-colors ${
                      active ? "text-brand-primary" : "text-ink-subtle"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>

                {badgeCount > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-bold tabular-nums transition-colors shrink-0 ${resolveBadgeClasses(item, active)}`}
                  >
                    {badgeCount > 99 ? "99+" : badgeCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* 3. Footer: Thông tin đối tác & Đăng xuất */}
      <div className="p-4 border-t border-border-subtle bg-slate-50/70">
        <div className="flex items-center gap-3 mb-3">
          {user?.avatar_url || user?.avatar ? (
            <img
              src={user.avatar_url || user.avatar}
              alt={businessName}
              className="w-9 h-9 rounded-full object-cover border border-brand-primary/25 shrink-0 shadow-2xs"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-brand-primary/15 text-brand-primary border border-brand-primary/20 flex items-center justify-center font-bold text-sm shrink-0">
              {(businessName || "P").charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <Typography variant="body-sm" className="font-semibold text-ink-primary truncate">
              {businessName}
            </Typography>
            <Typography variant="caption" className="text-xs text-ink-subtle truncate block">
              {user?.email || "partner@socialtravelbooking.id.vn"}
            </Typography>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full py-2 px-3 rounded-lg border border-border-subtle bg-surface-elevated hover:bg-rose-50 hover:text-status-danger hover:border-rose-200 text-xs font-semibold text-ink-body flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-2xs"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Đăng xuất khỏi phiên</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <div className="lg:hidden w-full bg-surface-elevated border-b border-border-subtle px-4 py-3 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-brand-primary text-white flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4" />
          </div>
          <span className="font-bold text-sm text-ink-primary truncate max-w-[200px]">
            {businessName}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsMobileMenuOpen(true)}
          className="p-1.5 rounded-lg border border-border-subtle text-ink-primary hover:bg-slate-100 cursor-pointer"
          aria-label="Mở menu"
        >
          <Menu className="w-5 h-5" />
        </button>
      </div>

      {isMobileMenuOpen && (
        <div
          onClick={() => setIsMobileMenuOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs lg:hidden animate-in fade-in"
        />
      )}

      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-72 bg-surface-elevated border-r border-border-subtle transition-transform duration-300 lg:hidden ${
          isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {renderNavContent()}
      </aside>

      <aside className="hidden lg:flex w-64 bg-surface-elevated border-r border-border-subtle flex-col shrink-0 min-h-screen sticky top-0 h-screen">
        {renderNavContent()}
      </aside>
    </>
  );
}
