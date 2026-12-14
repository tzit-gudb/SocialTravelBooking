import React, { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { ChevronLeft, ChevronRight, X } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { colors, radius, spacing } from "../../../theme/tokens";
import {
  addDaysIso,
  diffDaysInclusive,
  formatDateShortVi,
  parseIsoToDate,
  toIsoDate,
} from "../models/tripPlannerModel";

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const QUICK_DURATIONS = [
  { label: "2N1Đ", days: 2 },
  { label: "3N2Đ", days: 3 },
  { label: "4N3Đ", days: 4 },
  { label: "5N4Đ", days: 5 },
  { label: "1 tuần", days: 7 },
];

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function isSameDay(a, b) {
  if (!a || !b) return false;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function buildMonthGrid(year, month) {
  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < startOffset; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/**
 * Lịch chọn Ngày đi – Ngày về trực quan (giống ExploreDatePickerModal ở Trang chủ)
 * Dùng cho Tạo lịch trình mới, Thêm ngày và Chỉnh sửa thông tin chuyến đi.
 */
export default function TripCalendarPickerModal({
  visible,
  startDateIso,
  endDateIso,
  daysCount = 3,
  onClose,
  onApply,
}) {
  const today = useMemo(() => startOfDay(new Date()), []);
  const [draftStart, setDraftStart] = useState(null);
  const [draftEnd, setDraftEnd] = useState(null);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  useEffect(() => {
    if (!visible) return;
    const s = parseIsoToDate(startDateIso) || today;
    const e =
      parseIsoToDate(endDateIso) ||
      parseIsoToDate(addDaysIso(toIsoDate(s), Math.max(0, Number(daysCount || 1) - 1))) ||
      s;
    setDraftStart(startOfDay(s));
    setDraftEnd(startOfDay(e));
    setViewYear(s.getFullYear());
    setViewMonth(s.getMonth());
  }, [visible, startDateIso, endDateIso, daysCount, today]);

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const canGoPrev =
    viewYear > today.getFullYear() ||
    (viewYear === today.getFullYear() && viewMonth > today.getMonth());

  const handlePrevMonth = () => {
    if (!canGoPrev) return;
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectCell = (date) => {
    if (!date || date < today) return;
    if (!draftStart || (draftStart && draftEnd && !isSameDay(draftStart, draftEnd))) {
      setDraftStart(date);
      setDraftEnd(date);
    } else if (date < draftStart) {
      setDraftStart(date);
      setDraftEnd(date);
    } else {
      // Kẹp tối đa 14 ngày
      const diff = Math.round((date - draftStart) / 86400000) + 1;
      if (diff > 14) {
        const capped = new Date(draftStart);
        capped.setDate(capped.getDate() + 13);
        setDraftEnd(capped);
      } else {
        setDraftEnd(date);
      }
    }
  };

  const handleQuickDuration = (days) => {
    const anchor = draftStart || today;
    const end = new Date(anchor);
    end.setDate(end.getDate() + Math.max(0, days - 1));
    setDraftStart(anchor);
    setDraftEnd(end);
  };

  const startIso = draftStart ? toIsoDate(draftStart) : toIsoDate(today);
  const endIso = draftEnd ? toIsoDate(draftEnd) : startIso;
  const totalDays = diffDaysInclusive(startIso, endIso);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View>
              <AppText style={styles.title}>Chọn ngày đi – ngày về</AppText>
              <AppText style={styles.subtitle}>
                {formatDateShortVi(startIso)} → {formatDateShortVi(endIso)} ({totalDays} ngày{" "}
                {Math.max(0, totalDays - 1)} đêm)
              </AppText>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Đóng">
              <X size={20} color={colors.inkPrimary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body}>
            {/* Chọn nhanh thời lượng */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.quickRow}
            >
              {QUICK_DURATIONS.map((opt) => {
                const active = totalDays === opt.days;
                return (
                  <Pressable
                    key={opt.label}
                    onPress={() => handleQuickDuration(opt.days)}
                    style={[styles.quickChip, active && styles.quickChipActive]}
                  >
                    <AppText style={[styles.quickText, active && { color: "#FFFFFF" }]}>
                      {opt.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Điều hướng tháng */}
            <View style={styles.monthHeader}>
              <Pressable
                onPress={handlePrevMonth}
                disabled={!canGoPrev}
                style={[styles.navBtn, !canGoPrev && { opacity: 0.35 }]}
              >
                <ChevronLeft size={18} color={colors.inkPrimary} />
              </Pressable>
              <AppText style={styles.monthTitle}>
                Tháng {viewMonth + 1} / {viewYear}
              </AppText>
              <Pressable onPress={handleNextMonth} style={styles.navBtn}>
                <ChevronRight size={18} color={colors.inkPrimary} />
              </Pressable>
            </View>

            {/* Thứ trong tuần */}
            <View style={styles.weekRow}>
              {WEEKDAYS.map((w) => (
                <AppText key={w} style={styles.weekLabel}>
                  {w}
                </AppText>
              ))}
            </View>

            {/* Lưới ngày */}
            <View style={styles.grid}>
              {cells.map((cell, idx) => {
                if (!cell) {
                  return <View key={`empty-${idx}`} style={styles.cellSlot} />;
                }
                const isPast = cell < today;
                const isStart = isSameDay(cell, draftStart);
                const isEnd = isSameDay(cell, draftEnd);
                const isInRange = draftStart && draftEnd && cell > draftStart && cell < draftEnd;
                const isToday = isSameDay(cell, today);

                return (
                  <Pressable
                    key={toIsoDate(cell)}
                    disabled={isPast}
                    onPress={() => handleSelectCell(cell)}
                    style={[
                      styles.cellSlot,
                      isInRange && styles.cellInRange,
                      (isStart || isEnd) && styles.cellEdge,
                    ]}
                  >
                    <AppText
                      style={[
                        styles.cellNum,
                        isPast && styles.cellNumPast,
                        isToday && !isStart && !isEnd && styles.cellNumToday,
                        (isStart || isEnd) && styles.cellNumEdge,
                      ]}
                    >
                      {cell.getDate()}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              onPress={() =>
                onApply?.({
                  start_date: startIso,
                  end_date: endIso,
                  days_count: totalDays,
                })
              }
              style={styles.applyBtn}
            >
              <AppText style={styles.applyBtnText}>
                Xác nhận · {totalDays} ngày ({formatDateShortVi(startIso)} –{" "}
                {formatDateShortVi(endIso)})
              </AppText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.52)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.surfaceElevated,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "88%",
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  title: { fontSize: 16.5, fontWeight: "700", color: colors.inkPrimary },
  subtitle: { fontSize: 12.5, color: colors.brandPrimary, fontWeight: "600", marginTop: 2 },
  closeBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  body: { padding: spacing.base, gap: spacing.md },
  quickRow: { gap: 8 },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  quickChipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  quickText: { fontSize: 12.5, fontWeight: "700", color: colors.inkBody },
  monthHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  monthTitle: { fontSize: 15, fontWeight: "700", color: colors.inkPrimary },
  weekRow: { flexDirection: "row" },
  weekLabel: {
    width: "14.285%",
    textAlign: "center",
    fontSize: 12,
    fontWeight: "700",
    color: colors.inkSubtle,
    paddingVertical: 4,
  },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cellSlot: {
    width: "14.285%",
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    marginVertical: 2,
  },
  cellInRange: { backgroundColor: colors.brandLight, borderRadius: 4 },
  cellEdge: { backgroundColor: colors.brandPrimary, borderRadius: 12 },
  cellNum: { fontSize: 14, fontWeight: "600", color: colors.inkPrimary },
  cellNumPast: { color: "#CBD5E1" },
  cellNumToday: { color: colors.brandPrimary, fontWeight: "800" },
  cellNumEdge: { color: "#FFFFFF", fontWeight: "700" },
  footer: {
    padding: spacing.base,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  applyBtn: {
    backgroundColor: colors.brandPrimary,
    minHeight: 48,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.md,
  },
  applyBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
});
