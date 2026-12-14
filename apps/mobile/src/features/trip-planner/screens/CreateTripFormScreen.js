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
import { ArrowLeft, Calendar, ChevronRight, Minus, Plus } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import FloatingToast from "../../../components/common/FloatingToast";
import { useAuth } from "../../../hooks/useAuth";
import { colors, radius, spacing } from "../../../theme/tokens";
import {
  addDaysIso,
  diffDaysInclusive,
  FALLBACK_DESTINATIONS,
  formatBudgetInput,
  formatDateShortVi,
  formatVndShort,
  formatVndWords,
  parseVndDigits,
  toIsoDate,
} from "../models/tripPlannerModel";
import tripPlannerApi from "../services/tripPlannerApi";
import DestinationAutocompleteInput from "../components/DestinationAutocompleteInput";
import TripCalendarPickerModal from "../components/TripCalendarPickerModal";

const BUDGET_PRESETS = [2000000, 5000000, 10000000, 15000000, 25000000];

/**
 * Màn hình 2A: Tạo lịch trình mới (Tùy chỉnh)
 * - Autocomplete toàn bộ 63 địa điểm du lịch & tỉnh thành (kèm ghi chú thuộc tỉnh nào).
 * - Lịch chọn Ngày đi – Ngày về trực quan giống Trang chủ.
 * - Nhập ngân sách định dạng VND tự động có dấu chấm ngăn cách & dòng quy đổi rõ ràng.
 */
export default function CreateTripFormScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useAuth();

  const defaultStart = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return toIsoDate(d);
  }, []);

  const [destinations, setDestinations] = useState(FALLBACK_DESTINATIONS);
  const [selectedDest, setSelectedDest] = useState(FALLBACK_DESTINATIONS[0]);
  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(() => addDaysIso(defaultStart, 2));
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [travelers, setTravelers] = useState(2);
  const [budgetDigits, setBudgetDigits] = useState("5000000");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    tripPlannerApi
      .getMeta()
      .then((res) => {
        if (Array.isArray(res?.data?.destinations) && res.data.destinations.length > 0) {
          setDestinations(res.data.destinations);
        }
      })
      .catch(() => {});
  }, []);

  const daysCount = useMemo(() => diffDaysInclusive(startDate, endDate), [startDate, endDate]);
  const budgetAmount = useMemo(() => parseVndDigits(budgetDigits), [budgetDigits]);

  const handleSubmit = async () => {
    if (!isAuthenticated) {
      setToast({ type: "warning", message: "Vui lòng đăng nhập để tạo lịch trình." });
      navigation.navigate("Auth");
      return;
    }

    const cleanPlace = (selectedDest?.name || "Việt Nam").replace(/^(Thành phố |Tỉnh )/, "");
    const cleanTitle =
      title.trim() || `Chuyến đi ${cleanPlace} ${daysCount}N${Math.max(0, daysCount - 1)}Đ`;

    setIsSubmitting(true);
    try {
      const res = await tripPlannerApi.createItinerary({
        title: cleanTitle,
        province_slug: selectedDest?.province_slug || "lam-dong",
        province_name: selectedDest?.province_name || "Tỉnh Lâm Đồng",
        hub_slug: selectedDest?.hub_slug || null,
        start_date: startDate,
        end_date: endDate,
        days_count: daysCount,
        travelers_count: travelers,
        budget_vnd: budgetAmount || null,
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

      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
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

        <View style={[styles.field, { zIndex: 30 }]}>
          <AppText style={styles.label}>Địa điểm du lịch</AppText>
          <DestinationAutocompleteInput
            destinations={destinations}
            value={selectedDest}
            onSelect={(item) => setSelectedDest(item)}
          />
        </View>

        <View style={styles.field}>
          <AppText style={styles.label}>Ngày đi – Ngày về</AppText>
          <Pressable
            onPress={() => setCalendarOpen(true)}
            style={({ pressed }) => [styles.calendarTrigger, pressed && { opacity: 0.85 }]}
          >
            <View style={styles.calIconWrap}>
              <Calendar size={18} color={colors.brandPrimary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText style={styles.calMainText}>
                {formatDateShortVi(startDate)} → {formatDateShortVi(endDate)}
              </AppText>
              <AppText style={styles.calSubText}>
                {daysCount} ngày {Math.max(0, daysCount - 1)} đêm · Chạm để mở lịch chọn ngày
              </AppText>
            </View>
            <ChevronRight size={18} color={colors.inkSubtle} />
          </Pressable>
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
            value={formatBudgetInput(budgetDigits)}
            onChangeText={(txt) => setBudgetDigits(txt.replace(/[^\d]/g, ""))}
            keyboardType="numeric"
            placeholder="5.000.000"
            style={styles.input}
          />
          {budgetAmount > 0 ? (
            <AppText style={styles.vndHelper}>
              = {budgetAmount.toLocaleString("vi-VN")} ₫ ({formatVndWords(budgetAmount)})
            </AppText>
          ) : null}
          <View style={styles.chipWrap}>
            {BUDGET_PRESETS.map((amt) => {
              const active = budgetAmount === amt;
              return (
                <Pressable
                  key={amt}
                  onPress={() => setBudgetDigits(String(amt))}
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

      <TripCalendarPickerModal
        visible={calendarOpen}
        startDateIso={startDate}
        endDateIso={endDate}
        daysCount={daysCount}
        onClose={() => setCalendarOpen(false)}
        onApply={({ start_date, end_date }) => {
          setStartDate(start_date);
          setEndDate(end_date);
          setCalendarOpen(false);
        }}
      />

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
  vndHelper: { fontSize: 12.5, fontWeight: "600", color: colors.brandDark },
  calendarTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  calIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.brandLight,
    alignItems: "center",
    justifyContent: "center",
  },
  calMainText: { fontSize: 14.5, fontWeight: "700", color: colors.inkPrimary },
  calSubText: { fontSize: 12, color: colors.inkSubtle },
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
