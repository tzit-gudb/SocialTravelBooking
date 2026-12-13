import React, { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, StyleSheet, TextInput, View } from "react-native";
import { Calendar, Minus, Plus, X } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { colors, radius, spacing } from "../../../theme/tokens";
import {
  addDaysIso,
  diffDaysInclusive,
  formatDateRangeVi,
  toIsoDate,
} from "../models/tripPlannerModel";

/**
 * Modal chỉnh sửa Ngày đi - Ngày về / Thêm ngày cho lịch trình
 */
export default function DateRangeModal({
  visible,
  startDate,
  endDate,
  daysCount = 1,
  onClose,
  onConfirm,
}) {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  useEffect(() => {
    if (!visible) return;
    const baseStart = startDate || toIsoDate(new Date());
    const baseEnd = endDate || addDaysIso(baseStart, Math.max(0, Number(daysCount || 1) - 1));
    setStart(baseStart);
    setEnd(baseEnd);
  }, [visible, startDate, endDate, daysCount]);

  const computedDays = useMemo(() => diffDaysInclusive(start, end), [start, end]);

  const adjustDays = (delta) => {
    const nextDays = Math.max(1, Math.min(14, computedDays + delta));
    setEnd(addDaysIso(start, nextDays - 1));
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <AppText style={styles.title}>Chọn ngày đi – ngày về</AppText>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={colors.inkPrimary} />
            </Pressable>
          </View>

          <View style={styles.body}>
            <View style={styles.previewBox}>
              <AppText style={styles.previewText}>
                {formatDateRangeVi(start, end, computedDays)} ({computedDays} ngày)
              </AppText>
            </View>

            <View style={styles.row2}>
              <View style={{ flex: 1, gap: 4 }}>
                <AppText style={styles.label}>Ngày đi (YYYY-MM-DD)</AppText>
                <View style={styles.inputBox}>
                  <Calendar size={14} color={colors.brandPrimary} />
                  <TextInput
                    value={start}
                    onChangeText={(val) => {
                      setStart(val);
                      if (/^\d{4}-\d{2}-\d{2}$/.test(val) && val > end) {
                        setEnd(addDaysIso(val, 1));
                      }
                    }}
                    placeholder="2026-12-20"
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={{ flex: 1, gap: 4 }}>
                <AppText style={styles.label}>Ngày về (YYYY-MM-DD)</AppText>
                <View style={styles.inputBox}>
                  <Calendar size={14} color={colors.brandPrimary} />
                  <TextInput
                    value={end}
                    onChangeText={setEnd}
                    placeholder="2026-12-23"
                    style={styles.input}
                  />
                </View>
              </View>
            </View>

            <View style={styles.stepperRow}>
              <AppText style={styles.label}>Thêm / bớt nhanh số ngày:</AppText>
              <Pressable onPress={() => adjustDays(-1)} style={styles.stepBtn}>
                <Minus size={15} color={colors.inkPrimary} />
              </Pressable>
              <AppText style={styles.daysText}>{computedDays} ngày</AppText>
              <Pressable onPress={() => adjustDays(1)} style={styles.stepBtn}>
                <Plus size={15} color={colors.inkPrimary} />
              </Pressable>
            </View>

            <Pressable
              onPress={() =>
                onConfirm?.({
                  start_date: start,
                  end_date: end,
                  days_count: computedDays,
                })
              }
              style={styles.saveBtn}
            >
              <AppText style={styles.saveBtnText}>Cập nhật lịch ngày</AppText>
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
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.base,
  },
  card: {
    width: "100%",
    maxWidth: 440,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.xl,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  title: { fontSize: 16, fontWeight: "700", color: colors.inkPrimary },
  closeBtn: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  body: { padding: spacing.base, gap: 12 },
  previewBox: {
    backgroundColor: colors.brandSubtle,
    padding: spacing.md,
    borderRadius: radius.lg,
    alignItems: "center",
  },
  previewText: { fontSize: 14, fontWeight: "700", color: colors.brandDark },
  row2: { flexDirection: "row", gap: 10 },
  label: { fontSize: 12.5, fontWeight: "600", color: colors.inkSubtle },
  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    minHeight: 42,
    backgroundColor: "#FFFFFF",
  },
  input: { flex: 1, fontSize: 13.5, color: colors.inkPrimary },
  stepperRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  daysText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.brandPrimary,
    minWidth: 58,
    textAlign: "center",
  },
  saveBtn: {
    backgroundColor: colors.brandPrimary,
    minHeight: 46,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  saveBtnText: { color: "#FFFFFF", fontSize: 14.5, fontWeight: "700" },
});
