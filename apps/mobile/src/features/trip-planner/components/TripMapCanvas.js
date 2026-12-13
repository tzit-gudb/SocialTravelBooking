import React from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import AppText from "../../../components/common/AppText";
import { colors, radius, spacing } from "../../../theme/tokens";
import { getDayColor } from "../models/tripPlannerModel";

export default function TripMapCanvas({ items = [], selectedStopKey = null, onSelectStop }) {
  return (
    <View style={styles.container}>
      <AppText style={styles.title}>Bản đồ tuyến đường ({items.length} điểm)</AppText>
      <AppText style={styles.subtitle}>
        Mở trên Mobile PWA (trình duyệt) để tương tác bản đồ vector MapLibre GL JS + OpenFreeMap.
      </AppText>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {items.map((item, idx) => (
          <Pressable
            key={item._localKey || idx}
            onPress={() => onSelectStop?.(item)}
            style={[
              styles.chip,
              item._localKey === selectedStopKey && {
                borderColor: colors.inkPrimary,
                borderWidth: 2,
              },
            ]}
          >
            <View style={[styles.badge, { backgroundColor: getDayColor(item.day_number) }]}>
              <AppText style={styles.badgeText}>{idx + 1}</AppText>
            </View>
            <AppText style={styles.chipText} numberOfLines={1}>
              {item.custom_name}
            </AppText>
          </Pressable>
        ))}
      </ScrollView>
      <AppText style={styles.attr}>OpenFreeMap © OpenMapTiles · OpenStreetMap · OSRM</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#E2E8F0",
    padding: spacing.base,
    justifyContent: "center",
    gap: spacing.sm,
  },
  title: { fontSize: 15, fontWeight: "700", color: colors.inkPrimary },
  subtitle: { fontSize: 12.5, color: colors.inkSubtle },
  chips: { gap: spacing.sm, paddingVertical: 4 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    maxWidth: 190,
  },
  badge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  chipText: { fontSize: 12.5, color: colors.inkPrimary, fontWeight: "600", flexShrink: 1 },
  attr: { fontSize: 10.5, color: colors.inkSubtle },
});
