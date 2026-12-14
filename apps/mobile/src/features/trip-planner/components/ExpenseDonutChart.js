import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, G } from "react-native-svg";
import AppText from "../../../components/common/AppText";
import { colors, radius, spacing } from "../../../theme/tokens";
import {
  EXPENSE_CATEGORIES,
  formatVndAlways,
  formatVndShort,
  MEMBER_CHART_COLORS,
} from "../models/tripPlannerModel";

/**
 * Biểu đồ tròn (Donut Chart) trực quan hóa chênh lệch chi tiêu nhóm:
 * - Mặc định hiển thị tỷ trọng theo Danh mục chi tiêu (Ăn uống, Lưu trú, Di chuyển, Vé, Mua sắm, Khác).
 * - Có nút chuyển nhanh sang xem "Theo thành viên đã chi".
 */
export default function ExpenseDonutChart({
  totalSpentVnd = 0,
  categoryBreakdown = [],
  memberBreakdown = [],
}) {
  const [viewMode, setViewMode] = useState("category"); // category | member

  const slices = useMemo(() => {
    if (viewMode === "category") {
      return (categoryBreakdown || []).map((row) => {
        const meta = EXPENSE_CATEGORIES.find((c) => c.key === row.category) || {
          label: "Khác",
          color: "#64748B",
        };
        return {
          key: row.category,
          label: meta.label,
          color: meta.color,
          amount: Number(row.amount_vnd || 0),
          pct: Number(row.percentage || 0),
        };
      });
    }
    return (memberBreakdown || []).map((row, idx) => ({
      key: row.name,
      label: row.name,
      color: MEMBER_CHART_COLORS[idx % MEMBER_CHART_COLORS.length],
      amount: Number(row.amount_vnd || 0),
      pct: Number(row.percentage || 0),
    }));
  }, [viewMode, categoryBreakdown, memberBreakdown]);

  if (!totalSpentVnd || totalSpentVnd <= 0 || slices.length === 0) {
    return null;
  }

  const size = 148;
  const strokeWidth = 22;
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  let cumulative = 0;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <AppText style={styles.title}>Phân bổ chi tiêu</AppText>
        <View style={styles.toggle}>
          <Pressable
            onPress={() => setViewMode("category")}
            style={[styles.toggleBtn, viewMode === "category" && styles.toggleBtnActive]}
          >
            <AppText
              style={[styles.toggleText, viewMode === "category" && styles.toggleTextActive]}
            >
              Danh mục
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => setViewMode("member")}
            style={[styles.toggleBtn, viewMode === "member" && styles.toggleBtnActive]}
          >
            <AppText style={[styles.toggleText, viewMode === "member" && styles.toggleTextActive]}>
              Thành viên
            </AppText>
          </Pressable>
        </View>
      </View>

      <View style={styles.chartRow}>
        <View style={styles.donutWrap}>
          <Svg width={size} height={size}>
            <G rotation="-90" origin={`${size / 2}, ${size / 2}`}>
              <Circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                stroke={colors.surfaceMuted}
                strokeWidth={strokeWidth}
                fill="none"
              />
              {slices.map((s) => {
                const frac = Math.max(0, s.amount / Math.max(1, totalSpentVnd));
                const dashLen = frac * circumference;
                const dashOffset = -cumulative * circumference;
                cumulative += frac;
                return (
                  <Circle
                    key={s.key}
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    stroke={s.color}
                    strokeWidth={strokeWidth}
                    strokeDasharray={`${dashLen} ${circumference}`}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="butt"
                    fill="none"
                  />
                );
              })}
            </G>
          </Svg>
          <View style={styles.centerOverlay} pointerEvents="none">
            <AppText style={styles.centerLabel}>Tổng chi</AppText>
            <AppText style={styles.centerValue}>{formatVndShort(totalSpentVnd)}</AppText>
          </View>
        </View>

        <View style={styles.legend}>
          {slices.map((s) => (
            <View key={s.key} style={styles.legendRow}>
              <View style={[styles.dot, { backgroundColor: s.color }]} />
              <View style={{ flex: 1 }}>
                <AppText style={styles.legendName} numberOfLines={1}>
                  {s.label}
                </AppText>
                <AppText style={styles.legendAmt}>{formatVndAlways(s.amount)}</AppText>
              </View>
              <AppText style={styles.legendPct}>{s.pct.toFixed(0)}%</AppText>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.base,
    gap: 12,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  title: { fontSize: 15, fontWeight: "700", color: colors.inkPrimary },
  toggle: {
    flexDirection: "row",
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    padding: 3,
    gap: 2,
  },
  toggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.sm,
  },
  toggleBtnActive: { backgroundColor: colors.surfaceElevated },
  toggleText: { fontSize: 11.5, fontWeight: "600", color: colors.inkSubtle },
  toggleTextActive: { color: colors.brandPrimary, fontWeight: "700" },
  chartRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  donutWrap: {
    width: 148,
    height: 148,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  centerOverlay: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  centerLabel: { fontSize: 11, color: colors.inkSubtle, fontWeight: "600" },
  centerValue: { fontSize: 15, fontWeight: "800", color: colors.inkPrimary },
  legend: { flex: 1, gap: 8 },
  legendRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  legendName: { fontSize: 12.5, fontWeight: "700", color: colors.inkPrimary },
  legendAmt: { fontSize: 11, color: colors.inkSubtle },
  legendPct: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.inkBody,
    minWidth: 34,
    textAlign: "right",
  },
});
