import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeft, Calendar, Minus, Plus, Search } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import FloatingToast from "../../../components/common/FloatingToast";
import { useAuth } from "../../../hooks/useAuth";
import { colors, radius, spacing } from "../../../theme/tokens";
import {
  addDaysIso,
  diffDaysInclusive,
  formatVndShort,
  POPULAR_PROVINCE_CENTERS,
  toIsoDate,
} from "../models/tripPlannerModel";
import tripPlannerApi from "../services/tripPlannerApi";

const BUDGET_PRESETS = [2000000, 5000000, 10000000, 15000000, 25000000];

/**
 * Màn hình 2A: Tạo lịch trình mới (Tùy chỉnh)
 * Nhập: Tiêu đề, Địa điểm du lịch (34 tỉnh/thành), Ngày đi - Ngày về, Số người, Tổng chi phí dự tính.
 */
export default function CreateTripFormScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useAuth();

  const defaultStart = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return toIsoDate(d);
  }, []);

  const [provinces, setProvinces] = useState([]);
  const [provSearch, setProvSearch] = useState("");
  const [selectedProv, setSelectedProv] = useState({ slug: "lam-dong", name: "Tỉnh Lâm Đồng" });
  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(() => addDaysIso(defaultStart, 2));
  const [travelers, setTravelers] = useState(2);
  const [budgetStr, setBudgetStr] = useState("5000000");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    tripPlannerApi
      .getMeta()
      .then((res) => {
        if (Array.isArray(res?.data?.provinces)) setProvinces(res.data.provinces);
      })
      .catch(() => {});
  }, []);

  const daysCount = useMemo(() => diffDaysInclusive(startDate, endDate), [startDate, endDate]);

  const filteredProvinces = useMemo(() => {
    const q = provSearch.trim().toLowerCase();
    const list =
      provinces.length > 0
        ? provinces
        : Object.entries(POPULAR_PROVINCE_CENTERS).map(([slug, info]) => ({
            slug,
            name: info.name,
          }));
    if (!q) return list.slice(0, 12);
    return list.filter(
      (p) =>
        String(p.name || "")
          .toLowerCase()
          .includes(q) ||
        String(p.slug || "").includes(q) ||
        (Array.isArray(p.aliases) && p.aliases.some((a) => String(a).toLowerCase().includes(q))),
    );
  }, [provinces, provSearch]);

  const handleAdjustDuration = (delta) => {
    const nextDays = Math.max(1, Math.min(14, daysCount + delta));
    setEndDate(addDaysIso(startDate, nextDays - 1));
  };

  const handleSubmit = async () => {
    if (!isAuthenticated) {
      setToast({ type: "warning", message: "Vui lòng đăng nhập để tạo lịch trình." });
      navigation.navigate("Auth");
      return;
    }

    const cleanTitle =
      title.trim() ||
      `Chuyến đi ${selectedProv.name.replace(/^(Thành phố |Tỉnh )/, "")} ${daysCount}N${Math.max(0, daysCount - 1)}Đ`;
    const budgetNum = Math.max(0, Number(String(budgetStr).replace(/[^\d]/g, "")) || 0);

    setIsSubmitting(true);
    try {
      const res = await tripPlannerApi.createItinerary({
        title: cleanTitle,
        province_slug: selectedProv.slug,
        province_name: selectedProv.name,
        hub_slug: POPULAR_PROVINCE_CENTERS[selectedProv.slug]?.hub || null,
        start_date: startDate,
        end_date: endDate,
        days_count: daysCount,
        travelers_count: travelers,
        budget_vnd: budgetNum || null,
        origin_mode: "manual",
        items: [],
      });

      if (res?.data?.id) {
        navigation.replace("TripDetail", { itineraryId: res.data.id, initialItinerary: res.data });
      }
    } catch (err) {
      setToast({ type: "error", message: err?.message || "Không thể tạo lịch trình." });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ArrowLeft size={20} color={colors.inkPrimary} />
        </Pressable>
        <AppText style={styles.topTitle}>Tạo lịch trình mới</AppText>
        <View style={{ width: 42 }} />
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.field}>
          <AppText style={styles.label}>Tiêu đề lịch trình</AppText>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Ví dụ: Đà Lạt cuối tuần cùng hội bạn thân"
            placeholderTextColor={colors.inkSubtle}
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <AppText style={styles.label}>Địa điểm du lịch (34 Tỉnh / Thành phố)</AppText>
          <View style={styles.searchBox}>
            <Search size={16} color={colors.inkSubtle} />
            <TextInput
              value={provSearch}
              onChangeText={setProvSearch}
              placeholder="Tìm tỉnh/thành phố (Đà Lạt, Phú Quốc, Huế, Sa Pa...)"
              placeholderTextColor={colors.inkSubtle}
              style={styles.searchInput}
            />
          </View>
          <View style={styles.chipWrap}>
            {filteredProvinces.map((p) => {
              const active = selectedProv.slug === p.slug;
              return (
                <Pressable
                  key={p.slug}
                  onPress={() => setSelectedProv({ slug: p.slug, name: p.name })}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <AppText style={[styles.chipText, active && styles.chipTextActive]}>
                    {p.name.replace(/^(Thành phố |Tỉnh )/, "")}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.field}>
          <AppText style={styles.label}>Ngày đi – Ngày về ({daysCount} ngày)</AppText>
          <View style={styles.row2}>
            <View style={{ flex: 1, gap: 4 }}>
              <AppText style={styles.subLabel}>Ngày đi (YYYY-MM-DD)</AppText>
              <View style={styles.dateWrap}>
                <Calendar size={15} color={colors.brandPrimary} />
                <TextInput
                  value={startDate}
                  onChangeText={(val) => {
                    setStartDate(val);
                    if (/^\d{4}-\d{2}-\d{2}$/.test(val) && val > endDate) {
                      setEndDate(addDaysIso(val, 1));
                    }
                  }}
                  placeholder="2026-12-20"
                  style={styles.dateInput}
                />
              </View>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <AppText style={styles.subLabel}>Ngày về (YYYY-MM-DD)</AppText>
              <View style={styles.dateWrap}>
                <Calendar size={15} color={colors.brandPrimary} />
                <TextInput
                  value={endDate}
                  onChangeText={setEndDate}
                  placeholder="2026-12-22"
                  style={styles.dateInput}
                />
              </View>
            </View>
          </View>

          <View style={styles.quickDaysRow}>
            <AppText style={styles.subLabel}>Chỉnh nhanh số ngày:</AppText>
            <Pressable onPress={() => handleAdjustDuration(-1)} style={styles.stepCircle}>
              <Minus size={15} color={colors.inkPrimary} />
            </Pressable>
            <AppText style={styles.daysBadge}>{daysCount} ngày</AppText>
            <Pressable onPress={() => handleAdjustDuration(1)} style={styles.stepCircle}>
              <Plus size={15} color={colors.inkPrimary} />
            </Pressable>
          </View>
        </View>

        <View style={styles.field}>
          <AppText style={styles.label}>Số người tham gia</AppText>
          <View style={styles.stepperCard}>
            <Pressable
              onPress={() => setTravelers((v) => Math.max(1, v - 1))}
              style={styles.stepCircle}
            >
              <Minus size={16} color={colors.inkPrimary} />
            </Pressable>
            <AppText style={styles.stepperValue}>{travelers} người</AppText>
            <Pressable
              onPress={() => setTravelers((v) => Math.min(20, v + 1))}
              style={styles.stepCircle}
            >
              <Plus size={16} color={colors.inkPrimary} />
            </Pressable>
          </View>
        </View>

        <View style={styles.field}>
          <AppText style={styles.label}>Tổng chi phí dự tính (VND)</AppText>
          <TextInput
            value={budgetStr}
            onChangeText={setBudgetStr}
            keyboardType="numeric"
            placeholder="5000000"
            style={styles.input}
          />
          <View style={styles.chipWrap}>
            {BUDGET_PRESETS.map((amt) => {
              const active = Number(budgetStr) === amt;
              return (
                <Pressable
                  key={amt}
                  onPress={() => setBudgetStr(String(amt))}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <AppText style={[styles.chipText, active && styles.chipTextActive]}>
                    {formatVndShort(amt)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.base) }]}>
        <Pressable
          onPress={handleSubmit}
          disabled={isSubmitting}
          style={({ pressed }) => [
            styles.submitBtn,
            isSubmitting && { opacity: 0.7 },
            pressed && { opacity: 0.9 },
          ]}
        >
          {isSubmitting ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <AppText style={styles.submitText}>Hoàn tất & Mở lịch trình</AppText>
          )}
        </Pressable>
      </View>

      <FloatingToast
        visible={Boolean(toast)}
        tone={toast?.type || "info"}
        message={toast?.message || ""}
        onClose={() => setToast(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surfaceBase },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.sm,
    minHeight: 54,
    backgroundColor: colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  backBtn: { width: 42, height: 42, alignItems: "center", justifyContent: "center" },
  topTitle: { fontSize: 17, fontWeight: "700", color: colors.inkPrimary },
  body: { padding: spacing.base, gap: spacing.lg, paddingBottom: 32 },
  field: { gap: 8 },
  label: { fontSize: 14, fontWeight: "700", color: colors.inkPrimary },
  subLabel: { fontSize: 12, fontWeight: "500", color: colors.inkSubtle },
  input: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    minHeight: 46,
    fontSize: 14.5,
    color: colors.inkPrimary,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    minHeight: 44,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.inkPrimary },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  chipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  chipText: { fontSize: 12.5, fontWeight: "600", color: colors.inkBody },
  chipTextActive: { color: "#FFFFFF" },
  row2: { flexDirection: "row", gap: 10 },
  dateWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    paddingHorizontal: 10,
    minHeight: 44,
  },
  dateInput: { flex: 1, fontSize: 13.5, color: colors.inkPrimary },
  quickDaysRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 4 },
  daysBadge: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.brandPrimary,
    minWidth: 64,
    textAlign: "center",
  },
  stepperCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.lg,
    padding: spacing.sm,
  },
  stepCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  stepperValue: { fontSize: 15.5, fontWeight: "700", color: colors.inkPrimary },
  footer: {
    padding: spacing.base,
    backgroundColor: colors.surfaceElevated,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  submitBtn: {
    backgroundColor: colors.brandPrimary,
    minHeight: 50,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  submitText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
});
