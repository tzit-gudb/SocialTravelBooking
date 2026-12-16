import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const DEFAULT_PER_PAGE_OPTIONS = [15, 30, 50];

function buildPageNumbers(currentPage, lastPage) {
  if (lastPage <= 7) {
    return Array.from({ length: lastPage }, (_, i) => i + 1);
  }

  const pages = new Set([1, lastPage, currentPage - 1, currentPage, currentPage + 1]);
  if (currentPage <= 3) {
    pages.add(2);
    pages.add(3);
    pages.add(4);
  } else if (currentPage >= lastPage - 2) {
    pages.add(lastPage - 1);
    pages.add(lastPage - 2);
    pages.add(lastPage - 3);
  }

  const sorted = Array.from(pages)
    .filter((p) => p >= 1 && p <= lastPage)
    .sort((a, b) => a - b);

  const tokens = [];
  for (let i = 0; i < sorted.length; i += 1) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
      tokens.push(`ellipsis-${sorted[i - 1]}`);
    }
    tokens.push(sorted[i]);
  }
  return tokens;
}

/**
 * Thanh phân trang dùng chung cho toàn bộ bảng quản lý Admin & Nhà cung cấp.
 * Hiển thị phạm vi bản ghi, bộ chọn số dòng/trang (15 / 30 / 50) và điều hướng nhảy trang trực tiếp.
 */
export default function PaginationBar({
  meta,
  itemCount = 0,
  itemLabel = "bản ghi",
  onPageChange,
  onPerPageChange,
  perPageOptions = DEFAULT_PER_PAGE_OPTIONS,
  isLoading = false,
  className = "",
}) {
  const currentPage = Math.max(1, Number(meta?.current_page || 1));
  const lastPage = Math.max(1, Number(meta?.last_page || 1));
  const perPage = Math.max(1, Number(meta?.per_page || 15));
  const total = Math.max(0, Number(meta?.total || 0));

  if (total === 0) return null;

  const startItem = itemCount > 0 ? (currentPage - 1) * perPage + 1 : 0;
  const endItem = itemCount > 0 ? Math.min(total, startItem + itemCount - 1) : 0;
  const pageTokens = buildPageNumbers(currentPage, lastPage);

  return (
    <div
      className={`px-4 sm:px-5 py-3.5 border-t border-border-subtle bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-ink-subtle ${className}`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span>
          Hiển thị{" "}
          <strong className="text-ink-primary">
            {startItem.toLocaleString("vi-VN")}–{endItem.toLocaleString("vi-VN")}
          </strong>{" "}
          trong tổng <strong className="text-ink-primary">{total.toLocaleString("vi-VN")}</strong>{" "}
          {itemLabel}
        </span>

        {typeof onPerPageChange === "function" ? (
          <label className="inline-flex items-center gap-1.5 text-ink-subtle">
            <span>Hiển thị</span>
            <select
              value={perPage}
              disabled={isLoading}
              onChange={(e) => onPerPageChange(Number(e.target.value))}
              className="px-2 py-1 rounded-lg border border-border-subtle bg-white text-ink-primary font-semibold focus:outline-none focus:ring-2 focus:ring-brand-primary/25 cursor-pointer disabled:opacity-50"
            >
              {perPageOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt} / trang
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {lastPage > 1 ? (
        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            disabled={isLoading || currentPage <= 1}
            onClick={() => onPageChange?.(currentPage - 1)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border-subtle bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed font-semibold text-ink-primary transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Trước</span>
          </button>

          {pageTokens.map((token) =>
            typeof token === "string" ? (
              <span key={token} className="px-1.5 text-ink-subtle select-none">
                …
              </span>
            ) : (
              <button
                key={token}
                type="button"
                disabled={isLoading}
                onClick={() => token !== currentPage && onPageChange?.(token)}
                className={`min-w-[30px] h-[30px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  token === currentPage
                    ? "bg-brand-primary text-white shadow-sm"
                    : "border border-border-subtle bg-white text-ink-primary hover:bg-slate-100"
                } disabled:opacity-60`}
              >
                {token}
              </button>
            ),
          )}

          <button
            type="button"
            disabled={isLoading || currentPage >= lastPage}
            onClick={() => onPageChange?.(currentPage + 1)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border-subtle bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed font-semibold text-ink-primary transition-colors cursor-pointer"
          >
            <span>Sau</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
