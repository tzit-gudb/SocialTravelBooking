import React, { memo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Typography from "../../../components/ui/Typography";
import { Skeleton } from "../../../components/ui/Skeleton";
import { queryKeys } from "../../../lib/queryClient";
import providerDashboardApi from "../services/providerDashboardApi";
import { formatCurrencyVnd } from "../models/serviceFormModel";

const PERIOD_OPTIONS = [
  { id: "7d", label: "7 ngày qua" },
  { id: "month_days", label: "Theo ngày" },
  { id: "12m", label: "Theo tháng" },
  { id: "5y", label: "Theo năm" },
];

const YEAR_OPTIONS = [2024, 2025, 2026, 2027];
const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => i + 1);

/**
 * Thẻ biểu đồ thống kê độc lập cho Nhà cung cấp có bộ lọc Ngày / Tháng / Năm riêng.
 * Sử dụng TanStack Query + keepPreviousData nên chuyển chu kỳ không nhấp nháy hay reload.
 */
function ProviderMetricChartCard({
  metric,
  title,
  subtitle,
  unit = "",
  isCurrency = false,
  accentColor = "bg-brand-primary",
  accentHover = "group-hover:bg-brand-hover",
  initialData = null,
}) {
  const defaultPeriod = initialData?.period || "12m";
  const [defaultYear] = useState(() => initialData?.year || new Date().getFullYear());
  const [defaultMonth] = useState(() => initialData?.month || new Date().getMonth() + 1);

  const [period, setPeriod] = useState(defaultPeriod);
  const [year, setYear] = useState(defaultYear);
  const [month, setMonth] = useState(defaultMonth);
  const [hasCustomizedFilter, setHasCustomizedFilter] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState(null);

  const isMatchesInitial =
    !hasCustomizedFilter &&
    initialData &&
    period === defaultPeriod &&
    year === defaultYear &&
    month === defaultMonth;

  const { data: queriedData, isFetching } = useQuery({
    queryKey: queryKeys.providerDashboardChart({ metric, period, year, month }),
    queryFn: async () => {
      const res = await providerDashboardApi.getChartData({ metric, period, year, month });
      return res?.data || null;
    },
    enabled: !isMatchesInitial,
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
  });

  const chartData = isMatchesInitial ? initialData : (queriedData ?? initialData);

  const series = Array.isArray(chartData?.series) ? chartData.series : [];
  const maxVal = Math.max(...series.map((s) => Number(s.value) || 0), 1);
  const totalVal = Number(chartData?.total || 0);
  const prevTotalVal = Number(chartData?.previous_total || 0);
  const growth = Number(chartData?.growth_percent || 0);

  const formatVal = (v) => {
    if (isCurrency) return formatCurrencyVnd(v);
    return `${Number(v).toLocaleString("vi-VN")}${unit ? ` ${unit}` : ""}`;
  };

  return (
    <div className="bg-surface-elevated border border-border-subtle rounded-xl p-5 flex flex-col justify-between gap-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-border-subtle pb-4">
        <div>
          <Typography variant="h3" className="text-base font-bold text-ink-primary">
            {title}
          </Typography>
          <p className="text-xs text-ink-subtle mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={period}
            onChange={(e) => {
              setHasCustomizedFilter(true);
              setPeriod(e.target.value);
            }}
            aria-label={`Chọn chu kỳ thời gian cho ${title}`}
            className="px-2.5 py-1.5 rounded-lg border border-border-subtle bg-surface-base text-xs font-semibold text-ink-primary outline-hidden focus:border-brand-primary cursor-pointer"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          {period === "month_days" && (
            <select
              value={month}
              onChange={(e) => {
                setHasCustomizedFilter(true);
                setMonth(Number(e.target.value));
              }}
              aria-label={`Chọn tháng cho ${title}`}
              className="px-2.5 py-1.5 rounded-lg border border-border-subtle bg-surface-base text-xs font-medium text-ink-primary outline-hidden focus:border-brand-primary cursor-pointer"
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  Tháng {m}
                </option>
              ))}
            </select>
          )}

          {period !== "7d" && (
            <select
              value={year}
              onChange={(e) => {
                setHasCustomizedFilter(true);
                setYear(Number(e.target.value));
              }}
              aria-label={`Chọn năm cho ${title}`}
              className="px-2.5 py-1.5 rounded-lg border border-border-subtle bg-surface-base text-xs font-medium text-ink-primary outline-hidden focus:border-brand-primary cursor-pointer"
            >
              {YEAR_OPTIONS.map((y) => (
                <option key={y} value={y}>
                  Năm {y}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <span className="text-xs text-ink-subtle block">Tổng trong kỳ đã chọn</span>
          <span className="text-xl sm:text-2xl font-bold text-ink-primary mt-0.5 block tabular-nums">
            {formatVal(totalVal)}
          </span>
        </div>

        <div className="text-right">
          <span
            className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
              growth > 0
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                : growth < 0
                  ? "bg-rose-50 text-rose-700 border border-rose-200"
                  : "bg-slate-100 text-ink-subtle border border-border-subtle"
            }`}
          >
            {growth > 0 ? `+${growth}%` : `${growth}%`} so với kỳ trước
          </span>
          <span className="text-[11px] text-ink-subtle block mt-1">
            Kỳ trước: {formatVal(prevTotalVal)}
          </span>
        </div>
      </div>

      {isFetching && !chartData ? (
        <Skeleton className="h-48 w-full" rounded="rounded-xl" />
      ) : (
        <div
          className={`relative pt-4 transition-opacity ${isFetching ? "opacity-55" : "opacity-100"}`}
        >
          <div className="h-5 mb-2 flex items-center justify-between text-xs">
            {hoveredIndex !== null && series[hoveredIndex] ? (
              <div className="px-2.5 py-1 rounded-md bg-slate-900 text-white font-medium">
                {series[hoveredIndex].full_label}:{" "}
                <strong>{formatVal(series[hoveredIndex].value)}</strong>
              </div>
            ) : (
              <span className="text-ink-subtle">Di chuột vào từng cột để xem số liệu chi tiết</span>
            )}
          </div>

          <div className="h-44 flex items-end gap-1 sm:gap-1.5 pt-4 pb-1 px-2 rounded-xl bg-slate-50/70 border border-border-subtle overflow-x-auto">
            {series.map((item, idx) => {
              const val = Number(item.value) || 0;
              const heightPercent = val > 0 ? Math.max(Math.round((val / maxVal) * 100), 8) : 3;
              const isHovered = hoveredIndex === idx;

              return (
                <div
                  key={idx}
                  onMouseEnter={() => setHoveredIndex(idx)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  className="flex-1 min-w-[18px] h-full flex flex-col items-center justify-end group cursor-pointer"
                >
                  <div className="w-full flex-1 flex items-end justify-center px-0.5">
                    <div
                      style={{ height: `${heightPercent}%` }}
                      className={`w-full max-w-[28px] rounded-t-md transition-all ${
                        val > 0
                          ? `${accentColor} ${accentHover} ${isHovered ? "ring-2 ring-brand-primary/30" : ""}`
                          : "bg-slate-200"
                      }`}
                    />
                  </div>
                  <span
                    className={`mt-1.5 text-[10px] leading-none select-none ${
                      isHovered ? "font-bold text-ink-primary" : "text-ink-subtle"
                    }`}
                  >
                    {item.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default memo(ProviderMetricChartCard);
