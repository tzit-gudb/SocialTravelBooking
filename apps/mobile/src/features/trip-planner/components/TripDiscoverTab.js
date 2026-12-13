import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Copy, Flame, MapPin, Users, X } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import Skeleton from "../../../components/common/Skeleton";
import { colors, radius, spacing } from "../../../theme/tokens";
import { formatVndShort } from "../models/tripPlannerModel";
import tripPlannerApi from "../services/tripPlannerApi";

/**
 * Tab 4: Khám phá (Lịch trình cộng đồng công khai + đếm lượt sử dụng + Sao chép vào lịch trình của tôi)
 */
export default function TripDiscoverTab({ provinceSlug, onCloneSuccess }) {
  const [scope, setScope] = useState("all"); // all | same_province
  const [sort, setSort] = useState("popular"); // popular | newest
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const [previewTrip, setPreviewTrip] = useState(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isCloning, setIsCloning] = useState(false);

  useEffect(() => {
    let mounted = true;
    setIsLoading(true);
    tripPlannerApi
      .discover({
        province_slug: scope === "same_province" ? provinceSlug : "",
        sort,
        per_page: 20,
      })
      .then((res) => {
        if (mounted) setItems(Array.isArray(res?.data) ? res.data : []);
      })
      .catch(() => {
        if (mounted) setItems([]);
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [provinceSlug, scope, sort]);

  const handleOpenPreview = async (tripId) => {
    setIsLoadingPreview(true);
    setPreviewTrip({ id: tripId, loading: true });
    try {
      const res = await tripPlannerApi.getPublicItinerary(tripId);
      setPreviewTrip(res?.data || null);
    } catch {
      setPreviewTrip(null);
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handleClone = async (tripId) => {
    setIsCloning(true);
    try {
      const res = await tripPlannerApi.cloneItinerary(tripId, {});
      if (res?.data?.id) {
        setPreviewTrip(null);
        onCloneSuccess?.(res.data);
      }
    } finally {
      setIsCloning(false);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.filterBar}>
        <Pressable
          onPress={() => setScope("all")}
          style={[styles.pill, scope === "all" && styles.pillActive]}
        >
          <AppText style={[styles.pillText, scope === "all" && styles.pillTextActive]}>
            Toàn Việt Nam
          </AppText>
        </Pressable>
        <Pressable
          onPress={() => setScope("same_province")}
          style={[styles.pill, scope === "same_province" && styles.pillActive]}
        >
          <AppText style={[styles.pillText, scope === "same_province" && styles.pillTextActive]}>
            Cùng tỉnh này
          </AppText>
        </Pressable>

        <Pressable
          onPress={() => setSort((s) => (s === "popular" ? "newest" : "popular"))}
          style={[styles.pill, { marginLeft: "auto" }]}
        >
          <AppText style={styles.pillText}>
            {sort === "popular" ? "Phổ biến nhất" : "Mới nhất"}
          </AppText>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
        {isLoading ? (
          <View style={{ gap: 12 }}>
            {[1, 2, 3].map((k) => (
              <Skeleton key={k} width="100%" height={138} borderRadius={16} />
            ))}
          </View>
        ) : items.length === 0 ? (
          <View style={styles.emptyCard}>
            <AppText style={styles.emptyTitle}>Chưa có lịch trình công khai cho bộ lọc này</AppText>
            <AppText style={styles.emptyDesc}>
              Thử chuyển sang "Toàn Việt Nam" để xem thêm gợi ý từ cộng đồng.
            </AppText>
          </View>
        ) : (
          items.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => handleOpenPreview(item.id)}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.92 }]}
            >
              <View style={styles.cardRow}>
                {item.cover_image_url ? (
                  <Image
                    source={{ uri: item.cover_image_url }}
                    style={styles.cover}
                    resizeMode="cover"
                  />
                ) : null}
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.badgeRow}>
                    <View style={styles.useBadge}>
                      <Flame size={12} color={colors.secondaryWarmHover} />
                      <AppText style={styles.useBadgeText}>
                        {item.clones_count || 0} lượt dùng
                      </AppText>
                    </View>
                    <AppText style={styles.authorText} numberOfLines={1}>
                      bởi {item.author?.name || "Cộng đồng"}
                    </AppText>
                  </View>

                  <AppText style={styles.title} numberOfLines={2}>
                    {item.title}
                  </AppText>

                  <View style={styles.metaRow}>
                    <MapPin size={12} color={colors.brandPrimary} />
                    <AppText style={styles.metaText}>
                      {item.province_name} · {item.days_count} ngày
                    </AppText>
                    <Users size={12} color={colors.inkSubtle} />
                    <AppText style={styles.metaText}>{item.travelers_count}</AppText>
                  </View>
                </View>
              </View>

              {Array.isArray(item.highlights) && item.highlights.length > 0 ? (
                <AppText style={styles.highlights} numberOfLines={2}>
                  Điểm nổi bật: {item.highlights.join(" → ")}
                </AppText>
              ) : null}

              <View style={styles.cardFooter}>
                <AppText style={styles.budgetText}>
                  Dự trù ~{formatVndShort(item.total_estimated_cost_vnd)} · {item.items_count} điểm
                </AppText>
                <Pressable onPress={() => handleOpenPreview(item.id)} style={styles.previewBtn}>
                  <Copy size={13} color={colors.brandPrimary} />
                  <AppText style={styles.previewBtnText}>Xem & Sao chép</AppText>
                </Pressable>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>

      {/* Modal xem chi tiết lịch trình cộng đồng & Sao chép */}
      <Modal
        visible={Boolean(previewTrip)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewTrip(null)}
      >
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <AppText style={styles.modalTitle} numberOfLines={1}>
                {previewTrip?.title || "Chi tiết lịch trình"}
              </AppText>
              <Pressable onPress={() => setPreviewTrip(null)} style={styles.closeBtn}>
                <X size={20} color={colors.inkPrimary} />
              </Pressable>
            </View>

            {isLoadingPreview || previewTrip?.loading ? (
              <View style={{ padding: spacing.lg, gap: 10 }}>
                <Skeleton width="80%" height={18} borderRadius={6} />
                <Skeleton width="100%" height={70} borderRadius={10} />
                <Skeleton width="100%" height={70} borderRadius={10} />
              </View>
            ) : previewTrip ? (
              <>
                <ScrollView contentContainerStyle={styles.modalBody}>
                  <AppText style={styles.modalMeta}>
                    {previewTrip.province_name} · {previewTrip.days_count} ngày ·{" "}
                    {previewTrip.travelers_count} người · {previewTrip.clones_count || 0} lượt sử
                    dụng
                  </AppText>

                  {(previewTrip.days || []).map((day) => (
                    <View key={day.day_number} style={styles.dayBox}>
                      <AppText style={styles.dayHeading}>
                        Ngày {day.day_number} ({day.items?.length || 0} điểm · {day.total_km} km)
                      </AppText>
                      {(day.items || []).map((st, idx) => (
                        <AppText key={st.id || idx} style={styles.dayStopLine}>
                          {idx + 1}. {st.start_time ? `[${st.start_time}] ` : ""}
                          {st.custom_name}
                        </AppText>
                      ))}
                    </View>
                  ))}
                </ScrollView>

                <View style={styles.modalFooter}>
                  <Pressable
                    disabled={isCloning}
                    onPress={() => handleClone(previewTrip.id)}
                    style={[styles.cloneBtn, isCloning && { opacity: 0.7 }]}
                  >
                    {isCloning ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Copy size={16} color="#FFFFFF" />
                        <AppText style={styles.cloneBtnText}>
                          Sao chép vào lịch trình của tôi
                        </AppText>
                      </>
                    )}
                  </Pressable>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  filterBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  pillActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  pillText: { fontSize: 12, fontWeight: "600", color: colors.inkBody },
  pillTextActive: { color: "#FFFFFF" },
  listContent: { padding: spacing.base, gap: 12, paddingBottom: 48 },
  emptyCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.xl,
    padding: spacing.xl,
    alignItems: "center",
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: colors.inkPrimary },
  emptyDesc: { fontSize: 13, color: colors.inkSubtle, textAlign: "center" },
  card: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
    gap: 8,
  },
  cardRow: { flexDirection: "row", gap: 10 },
  cover: { width: 76, height: 76, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted },
  badgeRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  useBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.secondaryWarmLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  useBadgeText: { fontSize: 11, fontWeight: "700", color: colors.secondaryWarmHover },
  authorText: { fontSize: 11.5, color: colors.inkSubtle, flex: 1 },
  title: { fontSize: 15, fontWeight: "700", color: colors.inkPrimary, lineHeight: 20 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  metaText: { fontSize: 12, color: colors.inkSubtle, fontWeight: "500" },
  highlights: { fontSize: 12.5, color: colors.inkBody, lineHeight: 18 },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingTop: 8,
  },
  budgetText: { fontSize: 12.5, fontWeight: "700", color: colors.inkPrimary },
  previewBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.brandSubtle,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.md,
  },
  previewBtnText: { fontSize: 12, fontWeight: "700", color: colors.brandPrimary },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.base,
  },
  modalCard: {
    width: "100%",
    maxWidth: 460,
    maxHeight: "86%",
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.xl,
    overflow: "hidden",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  modalTitle: { fontSize: 15.5, fontWeight: "700", color: colors.inkPrimary, flex: 1 },
  closeBtn: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  modalBody: { padding: spacing.base, gap: 12 },
  modalMeta: { fontSize: 12.5, color: colors.brandDark, fontWeight: "600" },
  dayBox: {
    backgroundColor: colors.surfaceBase,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 4,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  dayHeading: { fontSize: 13.5, fontWeight: "700", color: colors.inkPrimary, marginBottom: 2 },
  dayStopLine: { fontSize: 13, color: colors.inkBody, lineHeight: 19 },
  modalFooter: { padding: spacing.base, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  cloneBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.brandPrimary,
    minHeight: 48,
    borderRadius: radius.lg,
  },
  cloneBtnText: { color: "#FFFFFF", fontSize: 14.5, fontWeight: "700" },
});
