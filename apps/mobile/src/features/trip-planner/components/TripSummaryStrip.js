import React from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import AppText from "../../../components/common/AppText";
import { colors, radius, spacing } from "../../../theme/tokens";
import { formatDurationMinutes, formatVndShort, getDayColor } from "../models/tripPlannerModel";

export default function TripSummaryStrip({
  draft,
  totals,
  selectedDay,
  onSelectDay,
  onAddDay,
  isRouting = false,
}) {
  const daysCount = Math.max(1, Number(draft.days_count || 1));
  const budgetVnd = Number(draft.budget_vnd || 0);
  const overBudget = budgetVnd > 0 && totals.totalEstimatedCostVnd > budgetVnd;

  return (
    <View style={styles.container}>
      <View style={styles.metricsRow}>
        <View style={styles.metricItem}>
          <AppText style={styles.metricLabel}>Quãng đường</AppText>
          <AppText style={styles.metricValue}>
            {isRouting ? "Đang tính..." : `${totals.totalDistanceKm.toFixed(1)} km`}
          </AppText>
        </View>
        <View style={styles.divider} />
        <View style={styles.metricItem}>
          <AppText style={styles.metricLabel}>Di chuyển</AppText>
          <AppText style={styles.metricValue}>
            {formatDurationMinutes(totals.totalTravelMinutes)}
          </AppText>
        </View>
        <View style={styles.divider} />
        <View style={styles.metricItem}>
          <AppText style={styles.metricLabel}>Dự trù ({draft.travelers_count || 2} khách)</AppText>
          <AppText style={[styles.metricValue, overBudget && { color: colors.statusDanger }]}>
            {formatVndShort(totals.totalEstimatedCostVnd)}
            {budgetVnd > 0 ? ` / ${formatVndShort(budgetVnd)}` : ""}
          </AppText>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.daysRow}
      >
        <Pressable
          onPress={() => onSelectDay(0)}
          style={({ pressed }) => [
            styles.dayPill,
            selectedDay === 0 && styles.dayPillActive,
            pressed && { opacity: 0.85 },
          ]}
        >
          <AppText style={[styles.dayPillText, selectedDay === 0 && styles.dayPillTextActive]}>
            Tất cả ({draft.items?.length || 0})
          </AppText>
        </Pressable>

        {Array.from({ length: daysCount }, (_, i) => i + 1).map((dayNum) => {
          const isActive = selectedDay === dayNum;
          const dotColor = getDayColor(dayNum);
          const count = (draft.items || []).filter((x) => Number(x.day_number) === dayNum).length;
          return (
            <Pressable
              key={dayNum}
              onPress={() => onSelectDay(dayNum)}
              style={({ pressed }) => [
                styles.dayPill,
                isActive && { backgroundColor: dotColor, borderColor: dotColor },
                pressed && { opacity: 0.85 },
              ]}
            >
              <View style={[styles.dayDot, { backgroundColor: isActive ? "#FFFFFF" : dotColor }]} />
              <AppText style={[styles.dayPillText, isActive && styles.dayPillTextActive]}>
                Ngày {dayNum} ({count})
              </AppText>
            </Pressable>
          );
        })}

        {daysCount < 7 ? (
          <Pressable
            onPress={onAddDay}
            style={({ pressed }) => [styles.addDayPill, pressed && { opacity: 0.8 }]}
          >
            <AppText style={styles.addDayText}>+ Thêm ngày</AppText>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  metricsRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.base,
  },
  metricItem: {
    flex: 1,
    gap: 2,
  },
  metricLabel: {
    fontSize: 11.5,
    color: colors.inkSubtle,
    fontWeight: "500",
  },
  metricValue: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.inkPrimary,
  },
  divider: {
    width: 1,
    height: 28,
    backgroundColor: colors.borderSubtle,
    marginHorizontal: spacing.sm,
  },
  daysRow: {
    paddingHorizontal: spacing.base,
    gap: spacing.sm,
    alignItems: "center",
  },
  dayPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    minHeight: 34,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  dayPillActive: {
    backgroundColor: colors.inkPrimary,
    borderColor: colors.inkPrimary,
  },
  dayDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dayPillText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.inkBody,
  },
  dayPillTextActive: {
    color: "#FFFFFF",
  },
  addDayPill: {
    paddingHorizontal: 12,
    minHeight: 34,
    borderRadius: radius.full,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.brandPrimary,
    justifyContent: "center",
  },
  addDayText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.brandPrimary,
  },
});
