import React, { useEffect, useRef, useState } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { Check, MapPin, Plus, Search, X } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import Skeleton from "../../../components/common/Skeleton";
import { colors, radius, spacing } from "../../../theme/tokens";
import {
  CATEGORY_LABELS,
  formatDayLabelWithDate,
  formatVnd,
  PRICE_SOURCE_LABELS,
  SMART_PLACE_GROUPS,
} from "../models/tripPlannerModel";
import tripPlannerApi from "../services/tripPlannerApi";

/**
 * Modal chọn & thêm địa điểm vào Ngày X (Mở từ Floating Button "+ Thêm địa điểm" ở Tab Lịch trình)
 * - Tự động tải địa điểm thuộc tỉnh/thành của lịch trình.
 * - Phân loại thông minh: Tất cả · Điểm đến · Ăn uống · Cà phê · Chợ đêm · Lưu trú & STB.
 * - Cho phép chọn liên tiếp nhiều địa điểm mà không đóng hộp thoại.
 */
export default function AddPlacePickerModal({
  visible,
  provinceSlug,
  provinceName,
  startDate,
  targetDay = 1,
  initialGroup = "",
  onClose,
  onAddPlace,
  onBookService,
}) {
  const [smartGroup, setSmartGroup] = useState(initialGroup || "");
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [addedKeys, setAddedKeys] = useState({});
  const debounceRef = useRef(null);

  useEffect(() => {
    if (!visible) return;
    setAddedKeys({});
    setSmartGroup(initialGroup || "");
  }, [visible, targetDay, initialGroup]);

  useEffect(() => {
    if (!visible) return undefined;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setIsLoading(true);
      try {
        const res = await tripPlannerApi.searchPois({
          province_slug: provinceSlug || undefined,
          smart_group: smartGroup || undefined,
          q: query.trim() || undefined,
          per_page: 40,
        });
        setPlaces(Array.isArray(res?.data) ? res.data : []);
      } catch {
        setPlaces([]);
      } finally {
        setIsLoading(false);
      }
    }, 250);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [visible, provinceSlug, smartGroup, query]);

  const handlePick = (poi) => {
    const key = String(poi.id || poi.external_id || poi.name);
    setAddedKeys((prev) => ({ ...prev, [key]: (prev[key] || 0) + 1 }));
    onAddPlace?.(poi, targetDay);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <AppText style={styles.title}>
                Thêm vào {formatDayLabelWithDate(startDate, targetDay)}
              </AppText>
              <AppText style={styles.subtitle}>{provinceName || "Việt Nam"}</AppText>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Đóng">
              <X size={20} color={colors.inkPrimary} />
            </Pressable>
          </View>

          <View style={styles.searchWrap}>
            <View style={styles.searchBox}>
              <Search size={16} color={colors.inkSubtle} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Tìm điểm tham quan, quán ăn, cà phê, khách sạn..."
                placeholderTextColor={colors.inkSubtle}
                style={styles.searchInput}
              />
              {query.length > 0 ? (
                <Pressable onPress={() => setQuery("")} hitSlop={8}>
                  <X size={15} color={colors.inkSubtle} />
                </Pressable>
              ) : null}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.groupRow}
            >
              {SMART_PLACE_GROUPS.map((g) => {
                const active = smartGroup === g.key;
                return (
                  <Pressable
                    key={g.key || "all"}
                    onPress={() => setSmartGroup(g.key)}
                    style={[styles.groupPill, active && styles.groupPillActive]}
                  >
                    <AppText style={[styles.groupText, active && styles.groupTextActive]}>
                      {g.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <ScrollView contentContainerStyle={styles.listBody} showsVerticalScrollIndicator={false}>
            {isLoading ? (
              <View style={{ gap: 10 }}>
                {[1, 2, 3, 4].map((k) => (
                  <Skeleton key={k} width="100%" height={84} borderRadius={14} />
                ))}
              </View>
            ) : places.length === 0 ? (
              <View style={styles.emptyBox}>
                <AppText style={styles.emptyText}>
                  Chưa có địa điểm khớp với từ khóa hoặc bộ lọc này.
                </AppText>
              </View>
            ) : (
              places.map((poi) => {
                const key = String(poi.id || poi.external_id || poi.name);
                const countAdded = addedKeys[key] || 0;
                const priceMeta =
                  PRICE_SOURCE_LABELS[poi.price_source] || PRICE_SOURCE_LABELS.ai_estimated;

                return (
                  <View key={key} style={styles.card}>
                    <View style={styles.cardRow}>
                      {poi.image_url ? (
                        <Image
                          source={{ uri: poi.image_url }}
                          style={styles.thumb}
                          resizeMode="cover"
                        />
                      ) : null}
                      <View style={{ flex: 1, gap: 3 }}>
                        <View style={styles.tagRow}>
                          <AppText style={styles.catLabel}>
                            {CATEGORY_LABELS[poi.poi_category] || "Địa điểm"}
                          </AppText>
                          {poi.service_id ? (
                            <View style={styles.stbBadge}>
                              <AppText style={styles.stbBadgeText}>Đặt ngay STB</AppText>
                            </View>
                          ) : null}
                        </View>

                        <AppText style={styles.name} numberOfLines={2}>
                          {poi.name}
                        </AppText>

                        {poi.address ? (
                          <View style={styles.addrRow}>
                            <MapPin size={11} color={colors.inkSubtle} />
                            <AppText style={styles.addrText} numberOfLines={1}>
                              {poi.address}
                            </AppText>
                          </View>
                        ) : null}
                      </View>
                    </View>

                    <View style={styles.cardFooter}>
                      <View style={{ flex: 1 }}>
                        <AppText style={styles.priceVal}>
                          {formatVnd(poi.estimated_cost_vnd)}
                        </AppText>
                        <AppText style={styles.priceLbl}>{priceMeta.label}</AppText>
                      </View>

                      <View style={styles.btnGroup}>
                        {poi.service_id ? (
                          <Pressable
                            onPress={() => {
                              onClose?.();
                              onBookService?.(poi.service_id);
                            }}
                            style={styles.bookBtn}
                          >
                            <AppText style={styles.bookBtnText}>Xem dịch vụ</AppText>
                          </Pressable>
                        ) : null}
                        <Pressable
                          onPress={() => handlePick(poi)}
                          style={[styles.addBtn, countAdded > 0 && styles.addBtnDone]}
                        >
                          {countAdded > 0 ? (
                            <>
                              <Check size={14} color="#FFFFFF" />
                              <AppText style={styles.addBtnText}>Đã thêm ({countAdded})</AppText>
                            </>
                          ) : (
                            <>
                              <Plus size={14} color="#FFFFFF" />
                              <AppText style={styles.addBtnText}>Thêm</AppText>
                            </>
                          )}
                        </Pressable>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable onPress={onClose} style={styles.doneBtn}>
              <AppText style={styles.doneBtnText}>Xong · Quay lại lịch trình</AppText>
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
    backgroundColor: "rgba(15, 23, 42, 0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    height: "88%",
    backgroundColor: colors.surfaceBase,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    backgroundColor: colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  title: { fontSize: 16, fontWeight: "700", color: colors.inkPrimary },
  subtitle: { fontSize: 12.5, color: colors.inkSubtle },
  closeBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  searchWrap: {
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surfaceBase,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    paddingHorizontal: 12,
    minHeight: 42,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.inkPrimary },
  groupRow: { gap: 8, paddingBottom: 2 },
  groupPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  groupPillActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  groupText: { fontSize: 12.5, fontWeight: "600", color: colors.inkBody },
  groupTextActive: { color: "#FFFFFF" },
  listBody: { padding: spacing.base, gap: 10, paddingBottom: 24 },
  emptyBox: { paddingVertical: 32, alignItems: "center" },
  emptyText: { fontSize: 13.5, color: colors.inkSubtle, textAlign: "center" },
  card: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
    gap: 8,
  },
  cardRow: { flexDirection: "row", gap: 10 },
  thumb: { width: 58, height: 58, borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
  tagRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  catLabel: { fontSize: 11.5, fontWeight: "700", color: colors.brandPrimary },
  stbBadge: {
    backgroundColor: colors.secondaryWarmLight,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.sm,
  },
  stbBadgeText: { fontSize: 10, fontWeight: "700", color: colors.secondaryWarmHover },
  name: { fontSize: 14.5, fontWeight: "700", color: colors.inkPrimary, lineHeight: 20 },
  addrRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  addrText: { fontSize: 12, color: colors.inkSubtle, flex: 1 },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingTop: 8,
    gap: 8,
  },
  priceVal: { fontSize: 13.5, fontWeight: "700", color: colors.inkPrimary },
  priceLbl: { fontSize: 11, color: colors.inkSubtle },
  btnGroup: { flexDirection: "row", alignItems: "center", gap: 6 },
  bookBtn: {
    borderWidth: 1,
    borderColor: colors.secondaryWarm,
    paddingHorizontal: 10,
    minHeight: 34,
    borderRadius: radius.md,
    justifyContent: "center",
  },
  bookBtnText: { fontSize: 12, fontWeight: "700", color: colors.secondaryWarmHover },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: 12,
    minHeight: 34,
    borderRadius: radius.md,
  },
  addBtnDone: { backgroundColor: colors.statusSuccess },
  addBtnText: { color: "#FFFFFF", fontSize: 12.5, fontWeight: "700" },
  footer: {
    padding: spacing.base,
    backgroundColor: colors.surfaceElevated,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  doneBtn: {
    backgroundColor: colors.inkPrimary,
    minHeight: 46,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  doneBtnText: { color: "#FFFFFF", fontSize: 14.5, fontWeight: "700" },
});
