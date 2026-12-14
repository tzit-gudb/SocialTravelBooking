import React, { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { Calendar, ChevronRight, Minus, Plus, X } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { colors, radius, spacing } from "../../../theme/tokens";
import {
  addDaysIso,
  diffDaysInclusive,
  FALLBACK_DESTINATIONS,
  formatBudgetInput,
  formatDateShortVi,
  formatVndWords,
  GROUP_TYPE_OPTIONS,
  parseVndDigits,
  toIsoDate,
} from "../models/tripPlannerModel";
import DestinationAutocompleteInput from "./DestinationAutocompleteInput";
import TripCalendarPickerModal from "./TripCalendarPickerModal";

/**
 * Modal chỉnh sửa Tiêu đề & toàn bộ thông tin cấu hình của lịch trình (dùng cho cả lịch trình thủ công lẫn AI tạo)
 */
export default function EditTripMetaModal({ visible, draft, destinations = [], onClose, onSave }) {
  const [title, setTitle] = useState("");
  const [selectedDest, setSelectedDest] = useState(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [travelers, setTravelers] = useState(2);
  const [groupType, setGroupType] = useState("friends");
  const [budgetDigits, setBudgetDigits] = useState("");
  const [calendarOpen, setCalendarOpen] = useState(false);

  const destList = destinations.length > 0 ? destinations : FALLBACK_DESTINATIONS;

  useEffect(() => {
    if (!visible || !draft) return;
    setTitle(draft.title || "");
    const matched = destList.find((d) => draft.hub_slug && d.slug === draft.hub_slug) ||
      destList.find((d) => d.province_slug === draft.province_slug && d.type === "province") || {
        slug: draft.hub_slug || draft.province_slug,
        name: draft.province_name || "Việt Nam",
        type: draft.hub_slug ? "hub" : "province",
        province_slug: draft.province_slug,
        province_name: draft.province_name,
        hub_slug: draft.hub_slug || null,
      };
    setSelectedDest(matched);
    const s = draft.start_date || toIsoDate(new Date());
    const e = draft.end_date || addDaysIso(s, Math.max(0, Number(draft.days_count || 1) - 1));
    setStartDate(s);
    setEndDate(e);
    setTravelers(Math.max(1, Number(draft.travelers_count || 2)));
    setGroupType(draft.group_type || "friends");
    setBudgetDigits(draft.budget_vnd ? String(Math.round(Number(draft.budget_vnd))) : "");
  }, [visible, draft]);

  const daysCount = useMemo(() => diffDaysInclusive(startDate, endDate), [startDate, endDate]);
  const budgetAmount = useMemo(() => parseVndDigits(budgetDigits), [budgetDigits]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <AppText style={styles.title}>Chỉnh sửa thông tin lịch trình</AppText>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Đóng">
              <X size={20} color={colors.inkPrimary} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.body}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.field}>
              <AppText style={styles.label}>Tiêu đề lịch trình *</AppText>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Nhập tiêu đề chuyến đi..."
                style={styles.input}
              />
            </View>

            <View style={[styles.field, { zIndex: 30 }]}>
              <AppText style={styles.label}>Địa điểm du lịch chính</AppText>
              <DestinationAutocompleteInput
                destinations={destList}
                value={selectedDest}
                onSelect={(item) => setSelectedDest(item)}
              />
            </View>

            <View style={styles.field}>
              <AppText style={styles.label}>Ngày đi – Ngày về</AppText>
              <Pressable onPress={() => setCalendarOpen(true)} style={styles.calendarBtn}>
                <Calendar size={17} color={colors.brandPrimary} />
                <View style={{ flex: 1 }}>
                  <AppText style={styles.calText}>
                    {formatDateShortVi(startDate)} → {formatDateShortVi(endDate)} ({daysCount} ngày)
                  </AppText>
                </View>
                <ChevronRight size={17} color={colors.inkSubtle} />
              </Pressable>
            </View>

            <View style={styles.field}>
              <AppText style={styles.label}>Loại nhóm & Số người</AppText>
              <View style={styles.chipWrap}>
                {GROUP_TYPE_OPTIONS.map((g) => (
                  <Pressable
                    key={g.key}
                    onPress={() => setGroupType(g.key)}
                    style={[styles.chip, groupType === g.key && styles.chipActive]}
                  >
                    <AppText style={[styles.chipText, groupType === g.key && { color: "#FFFFFF" }]}>
                      {g.label}
                    </AppText>
                  </Pressable>
                ))}
              </View>
              <View style={styles.stepper}>
                <Pressable
                  onPress={() => setTravelers((v) => Math.max(1, v - 1))}
                  style={styles.stepBtn}
                >
                  <Minus size={15} color={colors.inkPrimary} />
                </Pressable>
                <AppText style={styles.stepVal}>{travelers} người</AppText>
                <Pressable
                  onPress={() => setTravelers((v) => Math.min(20, v + 1))}
                  style={styles.stepBtn}
                >
                  <Plus size={15} color={colors.inkPrimary} />
                </Pressable>
              </View>
            </View>

            <View style={styles.field}>
              <AppText style={styles.label}>Tổng ngân sách dự tính (VND)</AppText>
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
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              disabled={!title.trim()}
              onPress={() =>
                onSave?.({
                  title: title.trim(),
                  province_slug: selectedDest?.province_slug || draft?.province_slug || "lam-dong",
                  province_name:
                    selectedDest?.province_name || draft?.province_name || "Tỉnh Lâm Đồng",
                  hub_slug: selectedDest?.hub_slug ?? draft?.hub_slug ?? null,
                  start_date: startDate,
                  end_date: endDate,
                  days_count: daysCount,
                  travelers_count: travelers,
                  group_type: groupType,
                  budget_vnd: budgetAmount || null,
                })
              }
              style={[styles.saveBtn, !title.trim() && { opacity: 0.45 }]}
            >
              <AppText style={styles.saveBtnText}>Lưu thông tin lịch trình</AppText>
            </Pressable>
          </View>
        </View>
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
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.52)",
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
    justifyContent: "space-between",
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    backgroundColor: colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  title: { fontSize: 16, fontWeight: "700", color: colors.inkPrimary },
  closeBtn: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  body: { padding: spacing.base, gap: spacing.lg, paddingBottom: 28 },
  field: { gap: 8 },
  label: { fontSize: 13.5, fontWeight: "700", color: colors.inkPrimary },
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
  calendarBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    minHeight: 48,
  },
  calText: { fontSize: 14, fontWeight: "700", color: colors.inkPrimary },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  chipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  chipText: { fontSize: 12.5, fontWeight: "600", color: colors.inkBody },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.lg,
    padding: 6,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  stepVal: { fontSize: 14.5, fontWeight: "700", color: colors.inkPrimary },
  footer: {
    padding: spacing.base,
    backgroundColor: colors.surfaceElevated,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  saveBtn: {
    backgroundColor: colors.brandPrimary,
    minHeight: 48,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtnText: { color: "#FFFFFF", fontSize: 14.5, fontWeight: "700" },
});
