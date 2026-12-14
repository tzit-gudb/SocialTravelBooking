import React, { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { ArrowRight, Plus, Trash2, UserPlus, X } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import Skeleton from "../../../components/common/Skeleton";
import { colors, radius, spacing } from "../../../theme/tokens";
import {
  EXPENSE_CATEGORIES,
  formatBudgetInput,
  formatVndAlways,
  formatVndWords,
  parseVndDigits,
} from "../models/tripPlannerModel";
import ExpenseDonutChart from "./ExpenseDonutChart";

/**
 * Tab 2: Chi tiêu (Ứng dụng quản lý & chia tiền nhóm thu nhỏ)
 * - Không tự tạo thành viên mặc định: người dùng tự thêm thành viên thật của nhóm.
 * - Có Biểu đồ tròn Donut trực quan hóa chênh lệch theo Danh mục & theo Thành viên.
 */
export default function TripExpenseTab({
  summary,
  isLoading,
  onUpdateMembers,
  onAddExpense,
  onDeleteExpense,
}) {
  const [newMemberName, setNewMemberName] = useState("");
  const [addModalVisible, setAddModalVisible] = useState(false);

  const [title, setTitle] = useState("");
  const [amountDigits, setAmountDigits] = useState("");
  const [category, setCategory] = useState("food");
  const [paidBy, setPaidBy] = useState("");
  const [customPayer, setCustomPayer] = useState("");
  const [splitMembers, setSplitMembers] = useState([]);
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const members = summary?.members || [];
  const expenses = summary?.expenses || [];
  const settlements = summary?.settlements || [];
  const balances = summary?.balances || [];
  const amountNum = parseVndDigits(amountDigits);

  const openAddModal = () => {
    const names = members.map((m) => m.name);
    setTitle("");
    setAmountDigits("");
    setCategory("food");
    setPaidBy(names[0] || "");
    setCustomPayer("");
    setSplitMembers(names);
    setNotes("");
    setAddModalVisible(true);
  };

  const handleAddMember = () => {
    const clean = newMemberName.trim();
    if (!clean) return;
    const next = [...members.map((m) => m.name), clean];
    setNewMemberName("");
    onUpdateMembers?.(next);
  };

  const handleRemoveMember = (nameToRemove) => {
    onUpdateMembers?.(members.map((m) => m.name).filter((n) => n !== nameToRemove));
  };

  const toggleSplitMember = (name) => {
    setSplitMembers((prev) =>
      prev.includes(name)
        ? prev.length > 1
          ? prev.filter((x) => x !== name)
          : prev
        : [...prev, name],
    );
  };

  const effectivePayer = paidBy || customPayer.trim();

  const handleSubmitExpense = async () => {
    if (!title.trim() || amountNum < 1000 || !effectivePayer) return;
    setIsSubmitting(true);
    try {
      const targets =
        splitMembers.length > 0
          ? splitMembers
          : members.length > 0
            ? members.map((m) => m.name)
            : [effectivePayer];

      await onAddExpense?.({
        title: title.trim(),
        category,
        amount_vnd: amountNum,
        paid_by: effectivePayer,
        split_type: "equal",
        split_between: targets,
        notes: notes.trim() || null,
      });
      setAddModalVisible(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading && !summary) {
    return (
      <View style={{ padding: spacing.base, gap: 12 }}>
        <Skeleton width="100%" height={86} borderRadius={16} />
        <Skeleton width="100%" height={160} borderRadius={16} />
        <Skeleton width="100%" height={80} borderRadius={16} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Thẻ tổng chi tiêu */}
        <View style={styles.statsCard}>
          <View style={styles.statCol}>
            <AppText style={styles.statLabel}>Tổng nhóm đã chi</AppText>
            <AppText style={styles.statValue}>
              {formatVndAlways(summary?.total_spent_vnd || 0)}
            </AppText>
          </View>
          <View style={styles.vDivider} />
          <View style={styles.statCol}>
            <AppText style={styles.statLabel}>Bình quân / người</AppText>
            <AppText style={[styles.statValue, { color: colors.brandPrimary }]}>
              {formatVndAlways(summary?.average_per_member_vnd || 0)}
            </AppText>
          </View>
        </View>

        {/* Biểu đồ tròn Donut trực quan hóa chênh lệch chi tiêu */}
        <ExpenseDonutChart
          totalSpentVnd={summary?.total_spent_vnd || 0}
          categoryBreakdown={summary?.category_breakdown || []}
          memberBreakdown={summary?.member_breakdown || []}
        />

        {/* Quản lý thành viên nhóm (người dùng tự thêm, không tự sinh sẵn) */}
        <View style={styles.card}>
          <AppText style={styles.cardTitle}>Thành viên trong chuyến đi ({members.length})</AppText>
          {members.length === 0 ? (
            <AppText style={styles.muted}>
              Chưa có thành viên nào. Hãy nhập tên từng người đi cùng bên dưới để theo dõi và chia
              tiền chính xác.
            </AppText>
          ) : (
            <View style={styles.memberWrap}>
              {members.map((m) => (
                <View key={m.id || m.name} style={styles.memberChip}>
                  <AppText style={styles.memberName}>{m.name}</AppText>
                  <Pressable onPress={() => handleRemoveMember(m.name)} hitSlop={6}>
                    <X size={13} color={colors.inkSubtle} />
                  </Pressable>
                </View>
              ))}
            </View>
          )}
          <View style={styles.addMemberRow}>
            <TextInput
              value={newMemberName}
              onChangeText={setNewMemberName}
              onSubmitEditing={handleAddMember}
              placeholder="Nhập tên thành viên (vd: An, Minh, Linh...)"
              placeholderTextColor={colors.inkSubtle}
              style={styles.memberInput}
            />
            <Pressable onPress={handleAddMember} style={styles.addMemberBtn}>
              <UserPlus size={16} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>

        {/* Bảng quyết toán chia tiền */}
        <View style={styles.card}>
          <AppText style={styles.cardTitle}>Gợi ý chia tiền cuối chuyến</AppText>
          {settlements.length === 0 ? (
            <AppText style={styles.muted}>
              {expenses.length === 0
                ? "Ghi lại khoản chi đầu tiên để hệ thống tự tính bảng chia tiền cho cả nhóm."
                : "Các thành viên đã cân bằng chi tiêu, không cần chuyển khoản thêm!"}
            </AppText>
          ) : (
            <View style={{ gap: 8 }}>
              {settlements.map((st, idx) => (
                <View key={`${st.from}-${st.to}-${idx}`} style={styles.settleRow}>
                  <AppText style={styles.settleName}>{st.from}</AppText>
                  <ArrowRight size={14} color={colors.brandPrimary} />
                  <AppText style={styles.settleName}>{st.to}</AppText>
                  <AppText style={styles.settleAmt}>{formatVndAlways(st.amount_vnd)}</AppText>
                </View>
              ))}
            </View>
          )}

          {balances.length > 0 && expenses.length > 0 ? (
            <View style={styles.balanceList}>
              {balances.map((b) => (
                <View key={b.name} style={styles.balanceRow}>
                  <AppText style={styles.balanceName}>{b.name}</AppText>
                  <AppText style={styles.balancePaid}>Đã trả {formatVndAlways(b.paid_vnd)}</AppText>
                  <AppText
                    style={[
                      styles.balanceNet,
                      { color: b.net_vnd >= 0 ? colors.statusSuccess : colors.statusDanger },
                    ]}
                  >
                    {b.net_vnd >= 0 ? `+${formatVndAlways(b.net_vnd)}` : formatVndAlways(b.net_vnd)}
                  </AppText>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        {/* Lịch sử khoản chi */}
        <View style={styles.card}>
          <AppText style={styles.cardTitle}>Chi tiết các khoản chi ({expenses.length})</AppText>
          {expenses.length === 0 ? (
            <AppText style={styles.muted}>Chưa có khoản chi nào được ghi nhận.</AppText>
          ) : (
            <View style={{ gap: 10 }}>
              {expenses.map((exp) => {
                const catLabel =
                  EXPENSE_CATEGORIES.find((c) => c.key === exp.category)?.label || "Khác";
                const targets = Array.isArray(exp.split_between)
                  ? exp.split_between.join(", ")
                  : "Cả nhóm";
                return (
                  <View key={exp.id} style={styles.expenseItem}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText style={styles.expTitle}>{exp.title}</AppText>
                      <AppText style={styles.expMeta}>
                        {catLabel} · {exp.paid_by} đã trả · Chia cho: {targets}
                      </AppText>
                      {exp.notes ? <AppText style={styles.expNote}>{exp.notes}</AppText> : null}
                    </View>
                    <View style={{ alignItems: "flex-end", gap: 4 }}>
                      <AppText style={styles.expAmt}>{formatVndAlways(exp.amount_vnd)}</AppText>
                      <Pressable onPress={() => onDeleteExpense?.(exp.id)} hitSlop={8}>
                        <Trash2 size={14} color={colors.statusDanger} />
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      <Pressable onPress={openAddModal} style={styles.fab}>
        <Plus size={18} color="#FFFFFF" />
        <AppText style={styles.fabText}>Ghi khoản chi</AppText>
      </Pressable>

      {/* Modal thêm khoản chi */}
      <Modal
        visible={addModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAddModalVisible(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <AppText style={styles.modalTitle}>Ghi khoản chi mới</AppText>
              <Pressable onPress={() => setAddModalVisible(false)} style={styles.closeBtn}>
                <X size={20} color={colors.inkPrimary} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.modalBody}>
              <AppText style={styles.fieldLabel}>Nội dung chi tiêu *</AppText>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Ví dụ: Ăn tối lẩu gà lá é, Thuê xe máy..."
                style={styles.input}
              />

              <AppText style={styles.fieldLabel}>Số tiền (VND) *</AppText>
              <TextInput
                value={formatBudgetInput(amountDigits)}
                onChangeText={(txt) => setAmountDigits(txt.replace(/[^\d]/g, ""))}
                keyboardType="numeric"
                placeholder="450.000"
                style={styles.input}
              />
              {amountNum > 0 ? (
                <AppText style={styles.vndHelper}>
                  = {amountNum.toLocaleString("vi-VN")} ₫ ({formatVndWords(amountNum)})
                </AppText>
              ) : null}

              <AppText style={styles.fieldLabel}>Danh mục</AppText>
              <View style={styles.chipWrap}>
                {EXPENSE_CATEGORIES.map((c) => (
                  <Pressable
                    key={c.key}
                    onPress={() => setCategory(c.key)}
                    style={[styles.chip, category === c.key && styles.chipActive]}
                  >
                    <AppText style={[styles.chipText, category === c.key && styles.chipTextActive]}>
                      {c.label}
                    </AppText>
                  </Pressable>
                ))}
              </View>

              <AppText style={styles.fieldLabel}>Ai là người trả tiền? *</AppText>
              {members.length > 0 ? (
                <View style={styles.chipWrap}>
                  {members.map((m) => (
                    <Pressable
                      key={m.name}
                      onPress={() => setPaidBy(m.name)}
                      style={[styles.chip, paidBy === m.name && styles.chipActive]}
                    >
                      <AppText
                        style={[styles.chipText, paidBy === m.name && styles.chipTextActive]}
                      >
                        {m.name}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
              ) : (
                <TextInput
                  value={customPayer}
                  onChangeText={setCustomPayer}
                  placeholder="Nhập tên người trả tiền (vd: Minh)..."
                  style={styles.input}
                />
              )}

              {members.length > 0 ? (
                <>
                  <AppText style={styles.fieldLabel}>Chia đều cho những ai?</AppText>
                  <View style={styles.chipWrap}>
                    {members.map((m) => {
                      const selected = splitMembers.includes(m.name);
                      return (
                        <Pressable
                          key={m.name}
                          onPress={() => toggleSplitMember(m.name)}
                          style={[styles.chip, selected && styles.chipDarkActive]}
                        >
                          <AppText style={[styles.chipText, selected && styles.chipTextActive]}>
                            {m.name}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}

              <AppText style={styles.fieldLabel}>Ghi chú (tùy chọn)</AppText>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                placeholder="Ghi chú thêm..."
                style={styles.input}
              />

              <Pressable
                disabled={isSubmitting || !title.trim() || amountNum < 1000 || !effectivePayer}
                onPress={handleSubmitExpense}
                style={[
                  styles.submitBtn,
                  (!title.trim() || amountNum < 1000 || !effectivePayer || isSubmitting) && {
                    opacity: 0.5,
                  },
                ]}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <AppText style={styles.submitText}>Lưu khoản chi</AppText>
                )}
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, position: "relative" },
  content: { padding: spacing.base, gap: spacing.md, paddingBottom: 96 },
  statsCard: {
    flexDirection: "row",
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.base,
    alignItems: "center",
  },
  statCol: { flex: 1, gap: 3 },
  statLabel: { fontSize: 12, color: colors.inkSubtle, fontWeight: "600" },
  statValue: { fontSize: 17, fontWeight: "700", color: colors.inkPrimary },
  vDivider: {
    width: 1,
    height: 36,
    backgroundColor: colors.borderSubtle,
    marginHorizontal: spacing.md,
  },
  card: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.base,
    gap: 10,
  },
  cardTitle: { fontSize: 15, fontWeight: "700", color: colors.inkPrimary },
  muted: { fontSize: 13, color: colors.inkSubtle, lineHeight: 19 },
  memberWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  memberChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.brandSubtle,
    borderWidth: 1,
    borderColor: colors.brandLight,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  memberName: { fontSize: 12.5, fontWeight: "600", color: colors.brandDark },
  addMemberRow: { flexDirection: "row", gap: 8, marginTop: 2 },
  memberInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    paddingHorizontal: 12,
    minHeight: 40,
    fontSize: 13.5,
    color: colors.inkPrimary,
  },
  addMemberBtn: {
    width: 42,
    height: 40,
    borderRadius: radius.lg,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  settleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.brandSubtle,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.lg,
  },
  settleName: { fontSize: 13.5, fontWeight: "700", color: colors.inkPrimary },
  settleAmt: { marginLeft: "auto", fontSize: 14, fontWeight: "700", color: colors.brandPrimary },
  balanceList: { borderTopWidth: 1, borderTopColor: colors.borderSubtle, paddingTop: 8, gap: 6 },
  balanceRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  balanceName: { fontSize: 13, fontWeight: "600", color: colors.inkPrimary, width: 90 },
  balancePaid: { fontSize: 12, color: colors.inkSubtle, flex: 1 },
  balanceNet: { fontSize: 13, fontWeight: "700" },
  expenseItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    paddingBottom: 10,
  },
  expTitle: { fontSize: 14.5, fontWeight: "700", color: colors.inkPrimary },
  expMeta: { fontSize: 12, color: colors.inkSubtle },
  expNote: { fontSize: 12, color: colors.inkBody, fontStyle: "italic" },
  expAmt: { fontSize: 14, fontWeight: "700", color: colors.inkPrimary },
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
    elevation: 6,
  },
  fabText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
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
    maxHeight: "88%",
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
  modalTitle: { fontSize: 16, fontWeight: "700", color: colors.inkPrimary },
  closeBtn: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  modalBody: { padding: spacing.base, gap: 10 },
  fieldLabel: { fontSize: 12.5, fontWeight: "600", color: colors.inkSubtle },
  vndHelper: { fontSize: 12, fontWeight: "600", color: colors.brandDark },
  input: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    minHeight: 44,
    fontSize: 14,
    color: colors.inkPrimary,
    backgroundColor: "#FFFFFF",
  },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  chipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  chipDarkActive: { backgroundColor: colors.inkPrimary, borderColor: colors.inkPrimary },
  chipText: { fontSize: 12.5, fontWeight: "600", color: colors.inkBody },
  chipTextActive: { color: "#FFFFFF" },
  submitBtn: {
    backgroundColor: colors.brandPrimary,
    minHeight: 46,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },
  submitText: { color: "#FFFFFF", fontSize: 14.5, fontWeight: "700" },
});
