import React from "react";
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { Crosshair, Plus, Search } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import Skeleton from "../../../components/common/Skeleton";
import { colors, radius, spacing } from "../../../theme/tokens";
import { CATEGORY_LABELS, formatVnd, POPULAR_PROVINCE_CENTERS } from "../models/tripPlannerModel";

export default function PoiSearchSheet({
  searchQuery,
  onChangeQuery,
  searchCategory,
  onChangeCategory,
  searchProvince,
  onChangeProvince,
  searchUseViewport,
  onToggleViewport,
  results = [],
  isLoading = false,
  targetDay = 1,
  pinModeActive = false,
  onTogglePinMode,
  onAddPoi,
  onBookService,
}) {
  return (
    <View style={styles.container}>
      <View style={styles.searchHeader}>
        <View style={styles.inputWrap}>
          <Search size={16} color={colors.inkSubtle} />
          <TextInput
            value={searchQuery}
            onChangeText={onChangeQuery}
            placeholder="Tìm địa danh, quán ăn, cafe, homestay toàn Việt Nam..."
            placeholderTextColor={colors.inkSubtle}
            style={styles.input}
          />
        </View>

        <View style={styles.toolRow}>
          <Pressable
            onPress={onToggleViewport}
            style={[styles.toggleBtn, searchUseViewport && styles.toggleBtnActive]}
          >
            <AppText style={[styles.toggleText, searchUseViewport && styles.toggleTextActive]}>
              {searchUseViewport ? "Đang lọc theo khung bản đồ" : "Tìm trong vùng bản đồ"}
            </AppText>
          </Pressable>

          <Pressable
            onPress={onTogglePinMode}
            style={[styles.toggleBtn, pinModeActive && styles.toggleBtnWarm]}
          >
            <Crosshair size={14} color={pinModeActive ? "#FFFFFF" : colors.inkPrimary} />
            <AppText style={[styles.toggleText, pinModeActive && styles.toggleTextActive]}>
              Ghim tùy chỉnh
            </AppText>
          </Pressable>
        </View>

        {!searchUseViewport ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            <Pressable
              onPress={() => onChangeProvince("")}
              style={[styles.pill, searchProvince === "" && styles.pillActive]}
            >
              <AppText style={[styles.pillText, searchProvince === "" && styles.pillTextActive]}>
                Toàn Việt Nam
              </AppText>
            </Pressable>
            {Object.entries(POPULAR_PROVINCE_CENTERS).map(([slug, info]) => (
              <Pressable
                key={slug}
                onPress={() => onChangeProvince(slug)}
                style={[styles.pill, searchProvince === slug && styles.pillActive]}
              >
                <AppText
                  style={[styles.pillText, searchProvince === slug && styles.pillTextActive]}
                >
                  {info.name.replace(/^(Thành phố |Tỉnh )/, "")}
                </AppText>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <Pressable
            onPress={() => onChangeCategory("")}
            style={[styles.pill, searchCategory === "" && styles.pillActiveDark]}
          >
            <AppText style={[styles.pillText, searchCategory === "" && styles.pillTextActive]}>
              Tất cả
            </AppText>
          </Pressable>
          {Object.entries(CATEGORY_LABELS).map(([catKey, label]) => (
            <Pressable
              key={catKey}
              onPress={() => onChangeCategory(catKey)}
              style={[styles.pill, searchCategory === catKey && styles.pillActiveDark]}
            >
              <AppText
                style={[styles.pillText, searchCategory === catKey && styles.pillTextActive]}
              >
                {label}
              </AppText>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
        {isLoading ? (
          <View style={{ gap: 10 }}>
            {[1, 2, 3, 4].map((k) => (
              <View key={k} style={styles.skeletonCard}>
                <Skeleton width={52} height={52} borderRadius={10} />
                <View style={{ flex: 1, gap: 6 }}>
                  <Skeleton width="72%" height={14} borderRadius={6} />
                  <Skeleton width="50%" height={12} borderRadius={6} />
                  <Skeleton width="35%" height={12} borderRadius={6} />
                </View>
              </View>
            ))}
          </View>
        ) : results.length === 0 ? (
          <View style={styles.emptyWrap}>
            <AppText style={styles.emptyTitle}>Không tìm thấy địa điểm khớp bộ lọc</AppText>
            <AppText style={styles.emptyDesc}>
              Thử đổi từ khóa, chọn "Toàn Việt Nam", hoặc bấm "Ghim tùy chỉnh" để chấm trực tiếp tọa
              độ lên bản đồ.
            </AppText>
          </View>
        ) : (
          results.map((poi) => {
            const isStb = Boolean(poi.service_id);
            return (
              <View key={poi.id || poi.external_id} style={styles.poiCard}>
                {poi.image_url ? (
                  <Image source={{ uri: poi.image_url }} style={styles.thumb} resizeMode="cover" />
                ) : null}
                <View style={styles.poiInfo}>
                  <View style={styles.metaRow}>
                    <AppText style={styles.catLabel}>
                      {CATEGORY_LABELS[poi.poi_category] || poi.poi_category} ·{" "}
                      {poi.province_name?.replace(/^(Thành phố |Tỉnh )/, "")}
                    </AppText>
                    {isStb ? (
                      <View style={styles.stbBadge}>
                        <AppText style={styles.stbBadgeText}>STB</AppText>
                      </View>
                    ) : null}
                  </View>
                  <AppText style={styles.poiName} numberOfLines={2}>
                    {poi.name}
                  </AppText>
                  <AppText style={styles.poiSub} numberOfLines={1}>
                    {formatVnd(poi.estimated_cost_vnd)} · ~{poi.estimated_duration_min || 60} phút
                    {poi.address ? ` · ${poi.address}` : ""}
                  </AppText>

                  <View style={styles.poiActions}>
                    <Pressable
                      onPress={() => onAddPoi?.(poi)}
                      style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.85 }]}
                    >
                      <Plus size={14} color="#FFFFFF" />
                      <AppText style={styles.addBtnText}>Thêm vào Ngày {targetDay}</AppText>
                    </Pressable>
                    {isStb ? (
                      <Pressable
                        onPress={() => onBookService?.(poi.service_id)}
                        style={({ pressed }) => [styles.bookBtn, pressed && { opacity: 0.85 }]}
                      >
                        <AppText style={styles.bookBtnText}>Đặt ngay</AppText>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  searchHeader: {
    padding: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  input: {
    flex: 1,
    fontSize: 13.5,
    color: colors.inkPrimary,
    paddingVertical: 8,
  },
  toolRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  toggleBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 36,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: 10,
  },
  toggleBtnActive: {
    backgroundColor: colors.brandPrimary,
    borderColor: colors.brandPrimary,
  },
  toggleBtnWarm: {
    backgroundColor: colors.secondaryWarm,
    borderColor: colors.secondaryWarm,
  },
  toggleText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.inkPrimary,
  },
  toggleTextActive: {
    color: "#FFFFFF",
  },
  filterRow: {
    gap: 6,
    paddingVertical: 2,
  },
  pill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  pillActive: {
    backgroundColor: colors.brandLight,
    borderColor: colors.brandPrimary,
  },
  pillActiveDark: {
    backgroundColor: colors.inkPrimary,
    borderColor: colors.inkPrimary,
  },
  pillText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.inkBody,
  },
  pillTextActive: {
    color: "#FFFFFF",
  },
  listContent: {
    padding: spacing.md,
    gap: spacing.sm,
    paddingBottom: 48,
  },
  skeletonCard: {
    flexDirection: "row",
    gap: 12,
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  poiCard: {
    flexDirection: "row",
    gap: 10,
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  thumb: {
    width: 60,
    height: 60,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  poiInfo: { flex: 1, gap: 4 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  catLabel: { fontSize: 11.5, fontWeight: "600", color: colors.inkSubtle },
  stbBadge: {
    backgroundColor: colors.secondaryWarmLight,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.sm,
  },
  stbBadgeText: { fontSize: 10, fontWeight: "700", color: colors.secondaryWarmHover },
  poiName: { fontSize: 14.5, fontWeight: "700", color: colors.inkPrimary },
  poiSub: { fontSize: 12, color: colors.inkSubtle },
  poiActions: { flexDirection: "row", gap: 8, marginTop: 4 },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: 12,
    minHeight: 34,
    borderRadius: radius.md,
  },
  addBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  bookBtn: {
    backgroundColor: colors.secondaryWarm,
    paddingHorizontal: 12,
    minHeight: 34,
    borderRadius: radius.md,
    justifyContent: "center",
  },
  bookBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  emptyWrap: { padding: spacing.xl, alignItems: "center", gap: 6 },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: colors.inkPrimary },
  emptyDesc: { fontSize: 13, color: colors.inkSubtle, textAlign: "center", lineHeight: 19 },
});
