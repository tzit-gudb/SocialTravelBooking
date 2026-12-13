import React from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { ArrowDown, ArrowUp, Pencil, RefreshCw, Trash2 } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { colors, radius, spacing } from "../../../theme/tokens";
import {
  CATEGORY_LABELS,
  formatVnd,
  getDayColor,
  PRICE_SOURCE_LABELS,
  SLOT_LABELS,
} from "../models/tripPlannerModel";

export default function TripStopCard({
  item,
  indexInDay,
  totalInDay,
  isSelected,
  onSelect,
  onMoveUp,
  onMoveDown,
  onEdit,
  onSuggestAlternatives,
  onRemove,
  onBookService,
}) {
  const dayColor = getDayColor(item.day_number);
  const priceMeta = PRICE_SOURCE_LABELS[item.price_source] || PRICE_SOURCE_LABELS.ai_estimated;
  const isStb = Boolean(item.service_id);

  return (
    <View style={styles.wrapper}>
      {indexInDay > 0 && Number(item.distance_from_prev_km || 0) > 0 ? (
        <View style={styles.legRow}>
          <View style={[styles.legLine, { backgroundColor: dayColor }]} />
          <AppText style={styles.legText}>
            Di chuyển {Number(item.distance_from_prev_km).toFixed(1)} km · ~
            {item.travel_minutes_from_prev || 0} phút
            {item.route_source === "osrm" ? " (OSRM)" : " (Ước tính)"}
          </AppText>
        </View>
      ) : null}

      <Pressable
        onPress={() => onSelect?.(item)}
        style={({ pressed }) => [
          styles.card,
          isSelected && {
            borderColor: dayColor,
            borderWidth: 1.5,
            backgroundColor: colors.brandSubtle,
          },
          pressed && { opacity: 0.94 },
        ]}
      >
        <View style={styles.headerRow}>
          <View
            style={[styles.seqBadge, { backgroundColor: isStb ? colors.secondaryWarm : dayColor }]}
          >
            <AppText style={styles.seqText}>{indexInDay + 1}</AppText>
          </View>

          <View style={styles.titleBlock}>
            <View style={styles.metaTopRow}>
              <AppText style={styles.slotText}>
                {item.start_time ? `${item.start_time} · ` : ""}
                {SLOT_LABELS[item.time_slot] || "Tham quan"} ·{" "}
                {CATEGORY_LABELS[item.poi_category] || item.poi_category}
              </AppText>
              {isStb ? (
                <View style={styles.stbTag}>
                  <AppText style={styles.stbTagText}>STB</AppText>
                </View>
              ) : null}
            </View>
            <AppText style={styles.name} numberOfLines={2}>
              {item.custom_name}
            </AppText>
            {item.address ? (
              <AppText style={styles.address} numberOfLines={1}>
                {item.address}
              </AppText>
            ) : null}
          </View>

          {item.image_url ? (
            <Image source={{ uri: item.image_url }} style={styles.thumb} resizeMode="cover" />
          ) : null}
        </View>

        {item.ai_reason ? <AppText style={styles.reason}>{item.ai_reason}</AppText> : null}
        {item.notes ? <AppText style={styles.notes}>Ghi chú: {item.notes}</AppText> : null}

        <View style={styles.costRow}>
          <View style={styles.costLeft}>
            <AppText style={styles.costValue}>
              {formatVnd(item.estimated_cost_vnd)}
              {item.time_slot === "stay" ? "/tổng lưu trú" : "/người"}
            </AppText>
            <View style={styles.priceBadge}>
              <AppText style={styles.priceBadgeText}>{priceMeta.label}</AppText>
            </View>
          </View>

          {isStb ? (
            <Pressable
              onPress={() => onBookService?.(item.service_id)}
              style={({ pressed }) => [styles.bookBtn, pressed && { opacity: 0.85 }]}
            >
              <AppText style={styles.bookBtnText}>Đặt ngay</AppText>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => onMoveUp?.(item)}
            disabled={indexInDay === 0}
            style={[styles.iconAction, indexInDay === 0 && { opacity: 0.35 }]}
            accessibilityLabel="Đưa lên trước"
          >
            <ArrowUp size={15} color={colors.inkBody} />
          </Pressable>
          <Pressable
            onPress={() => onMoveDown?.(item)}
            disabled={indexInDay >= totalInDay - 1}
            style={[styles.iconAction, indexInDay >= totalInDay - 1 && { opacity: 0.35 }]}
            accessibilityLabel="Đưa xuống sau"
          >
            <ArrowDown size={15} color={colors.inkBody} />
          </Pressable>
          <Pressable onPress={() => onEdit?.(item)} style={styles.textAction}>
            <Pencil size={13} color={colors.inkBody} />
            <AppText style={styles.textActionLabel}>Sửa chi phí</AppText>
          </Pressable>
          <Pressable onPress={() => onSuggestAlternatives?.(item)} style={styles.textAction}>
            <RefreshCw size={13} color={colors.brandPrimary} />
            <AppText style={[styles.textActionLabel, { color: colors.brandPrimary }]}>
              Đổi điểm gần
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => onRemove?.(item)}
            style={[styles.iconAction, { marginLeft: "auto" }]}
            accessibilityLabel="Xóa điểm dừng"
          >
            <Trash2 size={15} color={colors.statusDanger} />
          </Pressable>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: spacing.sm,
  },
  legRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 20,
    paddingBottom: 6,
  },
  legLine: {
    width: 3,
    height: 16,
    borderRadius: 2,
    opacity: 0.65,
  },
  legText: {
    fontSize: 11.5,
    color: colors.inkSubtle,
    fontWeight: "500",
  },
  card: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
    gap: 8,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  seqBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  seqText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "700",
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  metaTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  slotText: {
    fontSize: 11.5,
    color: colors.inkSubtle,
    fontWeight: "600",
  },
  stbTag: {
    backgroundColor: colors.secondaryWarmLight,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.sm,
  },
  stbTagText: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.secondaryWarmHover,
  },
  name: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.inkPrimary,
    lineHeight: 20,
  },
  address: {
    fontSize: 12,
    color: colors.inkSubtle,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  reason: {
    fontSize: 12.5,
    color: colors.brandDark,
    backgroundColor: colors.brandSubtle,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.md,
    lineHeight: 17,
  },
  notes: {
    fontSize: 12,
    color: colors.inkBody,
    fontStyle: "italic",
  },
  costRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 2,
  },
  costLeft: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    flex: 1,
  },
  costValue: {
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.inkPrimary,
  },
  priceBadge: {
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  priceBadgeText: {
    fontSize: 11,
    color: colors.inkSubtle,
    fontWeight: "500",
  },
  bookBtn: {
    backgroundColor: colors.secondaryWarm,
    paddingHorizontal: 14,
    minHeight: 34,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  bookBtnText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "700",
  },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingTop: 8,
  },
  iconAction: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  textAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    minHeight: 34,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  textActionLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.inkBody,
  },
});
