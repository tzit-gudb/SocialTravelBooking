import React from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import AppText from "../../../components/common/AppText";
import { colors, radius, spacing } from "../../../theme/tokens";
import { getDayColor } from "../models/tripPlannerModel";
import TripStopCard from "./TripStopCard";

export default function TripTimelineList({
  items = [],
  selectedDay = 0,
  selectedStopKey = null,
  onSelectStop,
  onMoveStop,
  onEditStop,
  onSuggestAlternatives,
  onRemoveStop,
  onBookService,
  onSwitchToAi,
  onSwitchToSearch,
}) {
  if (!items || items.length === 0) {
    return (
      <View style={styles.emptyBox}>
        <AppText style={styles.emptyTitle}>
          {selectedDay > 0
            ? `Ngày ${selectedDay} chưa có địa điểm nào`
            : "Chưa có điểm dừng nào trên bản đồ"}
        </AppText>
        <AppText style={styles.emptyDesc}>
          Bạn có thể để AI tự động dựng lịch trình tối ưu, hoặc tự tìm kiếm hơn 49.000 địa điểm toàn
          Việt Nam và chấm ghim tùy chỉnh ngay trên bản đồ.
        </AppText>
        <View style={styles.emptyActions}>
          <Pressable
            onPress={onSwitchToAi}
            style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.88 }]}
          >
            <AppText style={styles.primaryBtnText}>AI Tạo lịch trình</AppText>
          </Pressable>
          <Pressable
            onPress={onSwitchToSearch}
            style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.88 }]}
          >
            <AppText style={styles.secondaryBtnText}>Tìm & Thêm địa điểm</AppText>
          </Pressable>
        </View>
      </View>
    );
  }

  // Nhóm theo ngày
  const byDay = new Map();
  items.forEach((it) => {
    const d = Number(it.day_number || 1);
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(it);
  });
  const days = Array.from(byDay.keys()).sort((a, b) => a - b);

  return (
    <ScrollView contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
      {days.map((dayNum) => {
        const dayStops = byDay.get(dayNum);
        const dayKm = dayStops.reduce((acc, s) => acc + Number(s.distance_from_prev_km || 0), 0);
        return (
          <View key={dayNum} style={styles.dayGroup}>
            <View style={styles.dayHeader}>
              <View style={[styles.dayDot, { backgroundColor: getDayColor(dayNum) }]} />
              <AppText style={styles.dayTitle}>Ngày {dayNum}</AppText>
              <AppText style={styles.dayMeta}>
                {dayStops.length} điểm · {dayKm.toFixed(1)} km
              </AppText>
            </View>

            {dayStops.map((stop, idx) => (
              <TripStopCard
                key={stop._localKey || `${dayNum}-${idx}`}
                item={stop}
                indexInDay={idx}
                totalInDay={dayStops.length}
                isSelected={stop._localKey === selectedStopKey}
                onSelect={onSelectStop}
                onMoveUp={(s) => onMoveStop?.(s, "up")}
                onMoveDown={(s) => onMoveStop?.(s, "down")}
                onEdit={onEditStop}
                onSuggestAlternatives={onSuggestAlternatives}
                onRemove={onRemoveStop}
                onBookService={onBookService}
              />
            ))}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  listContent: {
    padding: spacing.base,
    paddingBottom: 48,
    gap: spacing.md,
  },
  dayGroup: {
    gap: 4,
  },
  dayHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  dayDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  dayTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.inkPrimary,
  },
  dayMeta: {
    fontSize: 12.5,
    color: colors.inkSubtle,
    marginLeft: "auto",
    fontWeight: "500",
  },
  emptyBox: {
    flex: 1,
    padding: spacing.xl,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.inkPrimary,
    textAlign: "center",
  },
  emptyDesc: {
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.inkSubtle,
    textAlign: "center",
    maxWidth: 340,
  },
  emptyActions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: 4,
  },
  primaryBtn: {
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.base,
    minHeight: 44,
    borderRadius: radius.lg,
    justifyContent: "center",
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "700",
  },
  secondaryBtn: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: spacing.base,
    minHeight: 44,
    borderRadius: radius.lg,
    justifyContent: "center",
  },
  secondaryBtnText: {
    color: colors.inkPrimary,
    fontSize: 13.5,
    fontWeight: "600",
  },
});
