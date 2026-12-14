import React, { useMemo, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import {
  ArrowDown,
  ArrowUp,
  CalendarPlus,
  Clock,
  Info,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Utensils,
} from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { colors, radius, spacing } from "../../../theme/tokens";
import {
  CATEGORY_LABELS,
  formatDayLabelWithDate,
  formatVnd,
  getDayColor,
  PRICE_SOURCE_LABELS,
} from "../models/tripPlannerModel";

const QUICK_START_TIMES = ["06:00", "07:00", "07:30", "08:00", "08:30", "09:00", "10:00"];

/**
 * Tab 1: Lịch trình (Full chiều cao màn hình)
 * - Dải ngày cụ thể + nút "Thêm ngày" mở lịch trực quan.
 * - Ô chọn Giờ xuất phát riêng cho từng ngày (mặc định 08:00) tự động trượt giờ toàn bộ điểm trong ngày.
 * - Thông báo giả định thời gian + cảnh báo nhẹ nếu toàn bộ lịch trình chưa có địa điểm ăn uống.
 */
export default function TripItineraryTab({
  draft,
  selectedDay,
  onSelectDay,
  onChangeDayStartTime,
  onOpenDateRange,
  onOpenAddPlace,
  onOpenAddFood,
  onMoveStop,
  onEditStop,
  onSuggestAlternatives,
  onRemoveStop,
  onBookService,
}) {
  const [showStartPicker, setShowStartPicker] = useState(false);

  const daysCount = Math.max(1, Number(draft.days_count || 1));
  const activeDay = selectedDay > 0 ? selectedDay : 1;
  const allItems = draft.items || [];
  const dayStops = allItems
    .filter((x) => Number(x.day_number) === activeDay)
    .sort((a, b) => Number(a.sort_order) - Number(b.sort_order));
  const dayColor = getDayColor(activeDay);

  const dayStartTimes = draft?.preferences?.day_start_times || {};
  const currentStartTime = dayStartTimes[String(activeDay)] || "08:00";

  const hasAnyFood = useMemo(() => allItems.some((it) => it.poi_category === "food"), [allItems]);

  return (
    <View style={styles.root}>
      <View style={styles.dayStripWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.dayStrip}
        >
          {Array.from({ length: daysCount }, (_, i) => i + 1).map((dayNum) => {
            const active = activeDay === dayNum;
            const c = getDayColor(dayNum);
            return (
              <Pressable
                key={dayNum}
                onPress={() => onSelectDay(dayNum)}
                style={[styles.dayPill, active && { backgroundColor: c, borderColor: c }]}
              >
                <AppText style={[styles.dayPillText, active && { color: "#FFFFFF" }]}>
                  {formatDayLabelWithDate(draft.start_date, dayNum)}
                </AppText>
              </Pressable>
            );
          })}

          <Pressable onPress={onOpenDateRange} style={styles.addDayBtn}>
            <CalendarPlus size={14} color={colors.brandPrimary} />
            <AppText style={styles.addDayText}>Thêm ngày</AppText>
          </Pressable>
        </ScrollView>

        {/* Thanh chọn giờ xuất phát của ngày đang chọn */}
        <View style={styles.startTimeBar}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Clock size={14} color={colors.brandPrimary} />
            <AppText style={styles.startTimeLabel}>Giờ xuất phát Ngày {activeDay}:</AppText>
          </View>
          <Pressable onPress={() => setShowStartPicker((v) => !v)} style={styles.startTimeBtn}>
            <AppText style={styles.startTimeVal}>{currentStartTime}</AppText>
            <AppText style={styles.startTimeChange}>Đổi giờ</AppText>
          </Pressable>
        </View>

        {showStartPicker ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.startPickerRow}
          >
            {QUICK_START_TIMES.map((t) => {
              const active = currentStartTime === t;
              return (
                <Pressable
                  key={t}
                  onPress={() => {
                    onChangeDayStartTime?.(activeDay, t);
                    setShowStartPicker(false);
                  }}
                  style={[styles.timeChip, active && styles.timeChipActive]}
                >
                  <AppText style={[styles.timeChipText, active && { color: "#FFFFFF" }]}>
                    {t}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
        {/* Cảnh báo nhẹ khi toàn bộ chuyến đi chưa có địa điểm ăn uống */}
        {allItems.length > 0 && !hasAnyFood ? (
          <View style={styles.foodWarnBanner}>
            <Utensils size={15} color="#B45309" />
            <AppText style={styles.foodWarnText}>
              Chuyến đi chưa có địa điểm ăn uống nào. Đừng quên bổ sung quán ngon địa phương nhé!
            </AppText>
            <Pressable
              onPress={() => (onOpenAddFood ? onOpenAddFood() : onOpenAddPlace?.())}
              style={styles.foodWarnBtn}
            >
              <AppText style={styles.foodWarnBtnText}>Thêm</AppText>
            </Pressable>
          </View>
        ) : null}

        {/* Thông báo giả định thời gian */}
        {dayStops.length > 0 ? (
          <View style={styles.assumptionBanner}>
            <Info size={13} color={colors.brandDark} />
            <AppText style={styles.assumptionText}>
              Thời gian giữa các địa điểm chỉ là giả định. Bạn có thể điều chỉnh cho phù hợp với nhu
              cầu của chuyến đi.
            </AppText>
          </View>
        ) : null}

        {dayStops.length === 0 ? (
          <View style={styles.emptyBox}>
            <AppText style={styles.emptyTitle}>
              {formatDayLabelWithDate(draft.start_date, activeDay)} chưa có điểm dừng
            </AppText>
            <AppText style={styles.emptyDesc}>
              Bấm nút "+ Thêm địa điểm" bên dưới để chọn các điểm tham quan, ăn uống, cà phê hoặc
              lưu trú tại {draft.province_name}. Điểm đầu tiên sẽ tự bắt đầu từ {currentStartTime}.
            </AppText>
          </View>
        ) : (
          dayStops.map((stop, idx) => {
            const isStb = Boolean(stop.service_id);
            const priceMeta =
              PRICE_SOURCE_LABELS[stop.price_source] || PRICE_SOURCE_LABELS.ai_estimated;
            const distKm = Number(stop.distance_from_prev_km || 0);
            const travelMin = Number(stop.travel_minutes_from_prev || 0);

            return (
              <View key={stop._localKey || `${activeDay}-${idx}`} style={styles.row}>
                {/* Cột trái: Thời gian tự trượt & khoảng cách di chuyển từ điểm liền trước */}
                <View style={styles.leftRail}>
                  {idx > 0 ? (
                    <View style={styles.travelBadge}>
                      <AppText style={styles.travelText}>
                        {distKm > 0 ? `${distKm.toFixed(1)} km` : "Gần"}
                      </AppText>
                      {travelMin > 0 ? (
                        <AppText style={styles.travelSub}>{travelMin}p</AppText>
                      ) : null}
                    </View>
                  ) : (
                    <View style={styles.startDotWrap}>
                      <AppText style={styles.startLabel}>Xuất phát</AppText>
                    </View>
                  )}

                  <View
                    style={[
                      styles.seqCircle,
                      { backgroundColor: isStb ? colors.secondaryWarm : dayColor },
                    ]}
                  >
                    <AppText style={styles.seqNum}>{idx + 1}</AppText>
                  </View>

                  <AppText style={styles.timeText}>{stop.start_time || currentStartTime}</AppText>
                  <AppText style={styles.durText}>{stop.duration_min || 100}p</AppText>

                  {idx < dayStops.length - 1 ? <View style={styles.railLine} /> : null}
                </View>

                {/* Cột phải: Chi tiết địa điểm */}
                <View style={styles.rightCard}>
                  <View style={styles.cardTop}>
                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={styles.tagRow}>
                        <AppText style={styles.catText}>
                          {CATEGORY_LABELS[stop.poi_category] || stop.poi_category}
                        </AppText>
                        {isStb ? (
                          <View style={styles.stbTag}>
                            <AppText style={styles.stbTagText}>Đặt ngay</AppText>
                          </View>
                        ) : null}
                      </View>
                      <AppText style={styles.stopName} numberOfLines={2}>
                        {stop.custom_name}
                      </AppText>
                      {stop.address ? (
                        <AppText style={styles.stopAddress} numberOfLines={2}>
                          {stop.address}
                        </AppText>
                      ) : null}
                    </View>
                    {stop.image_url ? (
                      <Image
                        source={{ uri: stop.image_url }}
                        style={styles.thumb}
                        resizeMode="cover"
                      />
                    ) : null}
                  </View>

                  {stop.notes ? <AppText style={styles.noteText}>{stop.notes}</AppText> : null}

                  <View style={styles.priceRow}>
                    <View style={{ flex: 1 }}>
                      <AppText style={styles.priceValue}>
                        {formatVnd(stop.estimated_cost_vnd)}
                        {stop.time_slot === "stay" ? " / lưu trú" : " / người"}
                      </AppText>
                      <AppText style={styles.priceLabel}>{priceMeta.label}</AppText>
                    </View>

                    {isStb ? (
                      <Pressable
                        onPress={() => onBookService?.(stop.service_id)}
                        style={styles.bookBtn}
                      >
                        <AppText style={styles.bookBtnText}>Đặt ngay</AppText>
                      </Pressable>
                    ) : null}
                  </View>

                  <View style={styles.actionRow}>
                    <Pressable
                      onPress={() => onMoveStop?.(stop, "up")}
                      disabled={idx === 0}
                      style={[styles.miniBtn, idx === 0 && { opacity: 0.35 }]}
                    >
                      <ArrowUp size={14} color={colors.inkBody} />
                    </Pressable>
                    <Pressable
                      onPress={() => onMoveStop?.(stop, "down")}
                      disabled={idx >= dayStops.length - 1}
                      style={[styles.miniBtn, idx >= dayStops.length - 1 && { opacity: 0.35 }]}
                    >
                      <ArrowDown size={14} color={colors.inkBody} />
                    </Pressable>
                    <Pressable onPress={() => onEditStop?.(stop)} style={styles.textMiniBtn}>
                      <Pencil size={12} color={colors.inkBody} />
                      <AppText style={styles.textMiniLabel}>Sửa</AppText>
                    </Pressable>
                    <Pressable
                      onPress={() => onSuggestAlternatives?.(stop)}
                      style={styles.textMiniBtn}
                    >
                      <RefreshCw size={12} color={colors.brandPrimary} />
                      <AppText style={[styles.textMiniLabel, { color: colors.brandPrimary }]}>
                        Đổi điểm
                      </AppText>
                    </Pressable>
                    <Pressable
                      onPress={() => onRemoveStop?.(stop)}
                      style={[styles.miniBtn, { marginLeft: "auto" }]}
                    >
                      <Trash2 size={14} color={colors.statusDanger} />
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Floating button thêm địa điểm */}
      <Pressable
        onPress={onOpenAddPlace}
        style={({ pressed }) => [styles.fab, pressed && { opacity: 0.9 }]}
        accessibilityRole="button"
      >
        <Plus size={18} color="#FFFFFF" />
        <AppText style={styles.fabText}>Thêm địa điểm</AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, position: "relative" },
  dayStripWrap: {
    backgroundColor: colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    paddingTop: spacing.sm,
    paddingBottom: 6,
    gap: 8,
  },
  dayStrip: { paddingHorizontal: spacing.base, gap: 8, alignItems: "center" },
  dayPill: {
    paddingHorizontal: 13,
    minHeight: 36,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    justifyContent: "center",
  },
  dayPillText: { fontSize: 12.5, fontWeight: "700", color: colors.inkBody },
  addDayBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    minHeight: 36,
    borderRadius: radius.full,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.brandPrimary,
  },
  addDayText: { fontSize: 12.5, fontWeight: "700", color: colors.brandPrimary },
  startTimeBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.base,
  },
  startTimeLabel: { fontSize: 12.5, fontWeight: "600", color: colors.inkSubtle },
  startTimeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.brandSubtle,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  startTimeVal: { fontSize: 12.5, fontWeight: "800", color: colors.brandDark },
  startTimeChange: { fontSize: 11.5, fontWeight: "600", color: colors.brandPrimary },
  startPickerRow: { paddingHorizontal: spacing.base, gap: 6, paddingBottom: 4 },
  timeChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  timeChipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  timeChipText: { fontSize: 12, fontWeight: "700", color: colors.inkBody },
  listContent: { padding: spacing.base, paddingBottom: 96, gap: 8 },
  foodWarnBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
    borderColor: "#FCD34D",
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
  },
  foodWarnText: { flex: 1, fontSize: 12, lineHeight: 17, color: "#92400E", fontWeight: "600" },
  foodWarnBtn: {
    backgroundColor: "#D97706",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.md,
  },
  foodWarnBtnText: { color: "#FFFFFF", fontSize: 11.5, fontWeight: "700" },
  assumptionBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.brandSubtle,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 4,
  },
  assumptionText: { flex: 1, fontSize: 11.5, lineHeight: 16, color: colors.brandDark },
  emptyBox: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.xl,
    alignItems: "center",
    gap: 8,
    marginTop: spacing.lg,
  },
  emptyTitle: { fontSize: 15.5, fontWeight: "700", color: colors.inkPrimary, textAlign: "center" },
  emptyDesc: { fontSize: 13.5, lineHeight: 20, color: colors.inkSubtle, textAlign: "center" },
  row: { flexDirection: "row", alignItems: "stretch", gap: 10 },
  leftRail: { width: 68, alignItems: "center", paddingTop: 2 },
  travelBadge: {
    backgroundColor: colors.brandSubtle,
    borderRadius: radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 3,
    alignItems: "center",
    marginBottom: 6,
  },
  travelText: { fontSize: 10.5, fontWeight: "700", color: colors.brandDark },
  travelSub: { fontSize: 10, color: colors.inkSubtle },
  startDotWrap: { marginBottom: 6 },
  startLabel: { fontSize: 10, fontWeight: "700", color: colors.brandPrimary },
  seqCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  seqNum: { color: "#FFFFFF", fontSize: 12.5, fontWeight: "700" },
  timeText: { fontSize: 12, fontWeight: "700", color: colors.inkPrimary, marginTop: 4 },
  durText: { fontSize: 11, color: colors.inkSubtle },
  railLine: {
    flex: 1,
    width: 2,
    backgroundColor: colors.borderStrong,
    marginTop: 6,
    minHeight: 20,
  },
  rightCard: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
    gap: 8,
    marginBottom: spacing.md,
  },
  cardTop: { flexDirection: "row", gap: 10 },
  tagRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  catText: { fontSize: 11.5, fontWeight: "600", color: colors.inkSubtle },
  stbTag: {
    backgroundColor: colors.secondaryWarmLight,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.sm,
  },
  stbTagText: { fontSize: 10, fontWeight: "700", color: colors.secondaryWarmHover },
  stopName: { fontSize: 15, fontWeight: "700", color: colors.inkPrimary, lineHeight: 20 },
  stopAddress: { fontSize: 12, color: colors.inkSubtle, lineHeight: 17 },
  thumb: { width: 58, height: 58, borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
  noteText: { fontSize: 12, color: colors.inkBody, fontStyle: "italic" },
  priceRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  priceValue: { fontSize: 13.5, fontWeight: "700", color: colors.inkPrimary },
  priceLabel: { fontSize: 11, color: colors.inkSubtle },
  bookBtn: {
    backgroundColor: colors.secondaryWarm,
    paddingHorizontal: 14,
    minHeight: 34,
    borderRadius: radius.md,
    justifyContent: "center",
  },
  bookBtnText: { color: "#FFFFFF", fontSize: 12.5, fontWeight: "700" },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingTop: 8,
  },
  miniBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  textMiniBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    minHeight: 32,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  textMiniLabel: { fontSize: 11.5, fontWeight: "600", color: colors.inkBody },
  fab: {
    position: "absolute",
    right: spacing.base,
    bottom: spacing.base,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: 16,
    minHeight: 48,
    borderRadius: radius.full,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  fabText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
});
