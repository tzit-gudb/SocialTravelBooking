import React, { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

const TONE_STYLES = {
  success: {
    rail: "bg-status-success",
    iconWrap: "bg-status-success-bg text-status-success",
    progress: "bg-status-success/40",
    Icon: CheckCircle2,
    role: "status",
  },
  error: {
    rail: "bg-status-danger",
    iconWrap: "bg-status-danger-bg text-status-danger",
    progress: "bg-status-danger/40",
    Icon: AlertCircle,
    role: "alert",
  },
  danger: {
    rail: "bg-status-danger",
    iconWrap: "bg-status-danger-bg text-status-danger",
    progress: "bg-status-danger/40",
    Icon: AlertCircle,
    role: "alert",
  },
  warning: {
    rail: "bg-status-warning",
    iconWrap: "bg-status-warning-bg text-status-warning",
    progress: "bg-status-warning/40",
    Icon: AlertTriangle,
    role: "alert",
  },
  info: {
    rail: "bg-brand-primary",
    iconWrap: "bg-brand-subtle text-brand-primary",
    progress: "bg-brand-primary/40",
    Icon: Info,
    role: "status",
  },
};

function ToastCard({
  tone = "info",
  title = "",
  message = "",
  actionLabel = "",
  actionHref = "",
  onAction = null,
  onClose = null,
  duration = 4500,
}) {
  const palette = TONE_STYLES[tone] || TONE_STYLES.info;
  const StatusIcon = palette.Icon;
  const isHoveredRef = useRef(false);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!onClose || !duration || duration <= 0) return undefined;

    const scheduleDismiss = (ms) => {
      timerRef.current = setTimeout(() => {
        if (isHoveredRef.current) {
          scheduleDismiss(800);
          return;
        }
        onClose();
      }, ms);
    };

    scheduleDismiss(duration);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [duration, onClose, title, message]);

  const primaryText = title || message;
  const secondaryText = title ? message : "";

  return (
    <div
      role={palette.role}
      aria-live={palette.role === "alert" ? "assertive" : "polite"}
      onMouseEnter={() => {
        isHoveredRef.current = true;
      }}
      onMouseLeave={() => {
        isHoveredRef.current = false;
      }}
      className="group stb-toast-enter relative w-[calc(100vw-2rem)] sm:w-[368px] overflow-hidden rounded-xl bg-surface-elevated border border-border-subtle shadow-[0_10px_30px_-10px_rgba(15,23,42,0.12),0_2px_8px_-2px_rgba(15,23,42,0.06)]"
    >
      {/* Dải nhấn trạng thái mảnh 3px bên trái */}
      <span
        aria-hidden="true"
        className={`absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full ${palette.rail}`}
      />

      <div className="flex items-start gap-3 pl-4 pr-3 py-3.5">
        <div
          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${palette.iconWrap}`}
        >
          <StatusIcon className="h-4 w-4" strokeWidth={2.1} />
        </div>

        <div className="min-w-0 flex-1 space-y-0.5 pt-0.5">
          <p className="text-[13.5px] font-semibold leading-snug text-ink-primary">{primaryText}</p>
          {secondaryText ? (
            <p className="text-[12.5px] leading-relaxed text-ink-subtle line-clamp-2">
              {secondaryText}
            </p>
          ) : null}

          {actionLabel && actionHref ? (
            <div className="pt-1">
              <Link
                to={actionHref}
                onClick={() => onClose?.()}
                className="inline-block text-[12.5px] font-semibold text-brand-primary hover:text-brand-hover hover:underline"
              >
                {actionLabel}
              </Link>
            </div>
          ) : actionLabel && onAction ? (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => {
                  onAction();
                  onClose?.();
                }}
                className="text-[12.5px] font-semibold text-brand-primary hover:text-brand-hover hover:underline cursor-pointer"
              >
                {actionLabel}
              </button>
            </div>
          ) : null}
        </div>

        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng thông báo"
            className="shrink-0 rounded-lg p-1 text-ink-subtle/70 hover:bg-surface-muted hover:text-ink-primary transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {/* Thanh tiến trình mảnh 2px tự ẩn (tạm dừng khi di chuột vào) */}
      {duration > 0 ? (
        <div className="h-[2px] w-full bg-surface-muted/70">
          <div
            key={`${tone}-${primaryText}-${secondaryText}`}
            className={`stb-toast-progress h-full w-full ${palette.progress}`}
            style={{ animationDuration: `${duration}ms` }}
          />
        </div>
      ) : null}
    </div>
  );
}

/**
 * Thông báo nổi đơn lẻ đặt tại góc dưới-phải để không che nút thao tác ở thanh tiêu đề hay modal.
 */
export default function FloatingToast({
  open = true,
  tone = "info",
  title = "",
  message = "",
  actionLabel = "",
  actionHref = "",
  onAction = null,
  onClose = null,
  duration = 4500,
}) {
  if (!open || (!title && !message)) return null;

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 pointer-events-auto">
      <ToastCard
        tone={tone}
        title={title}
        message={message}
        actionLabel={actionLabel}
        actionHref={actionHref}
        onAction={onAction}
        onClose={onClose}
        duration={duration}
      />
    </div>
  );
}

/**
 * Ngăn xếp nhiều thông báo nổi realtime (tối đa 3 thẻ, mới nhất ở dưới cùng gần tầm mắt).
 */
export function FloatingToastStack({ items = [], onDismiss }) {
  if (!Array.isArray(items) || items.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 flex flex-col gap-2.5 pointer-events-none">
      {items.slice(-3).map((item) => (
        <div key={item.id} className="pointer-events-auto">
          <ToastCard
            tone={item.tone || item.type || "info"}
            title={item.title || ""}
            message={item.message || ""}
            actionLabel={item.actionLabel || ""}
            actionHref={item.href || item.actionHref || ""}
            onAction={item.onAction || null}
            onClose={() => onDismiss?.(item.id)}
            duration={item.duration ?? 6500}
          />
        </div>
      ))}
    </div>
  );
}
