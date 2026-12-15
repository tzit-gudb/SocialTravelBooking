import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { CheckCircle2, Flag, ShieldAlert, X } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { colors, radius, spacing } from "../../../theme/tokens";
import socialService from "../services/socialService";
import SnappyBottomSheet from "./SnappyBottomSheet";

const REPORT_SCENARIOS = [
  {
    id: "hate_speech",
    title: "Ngôn từ thù ghét, xúc phạm hoặc phân biệt đối xử",
    desc: "Công kích cá nhân, chửi bới, kỳ thị vùng miền, giới tính hoặc tôn giáo.",
  },
  {
    id: "spam",
    title: "Spam, quảng cáo rác hoặc lặp lại gây phiền",
    desc: "Đăng liên kết rác, bán hàng trái phép hoặc lặp lại nội dung hàng loạt.",
  },
  {
    id: "misinformation",
    title: "Thông tin sai lệch, lừa đảo du lịch",
    desc: "Mạo danh cơ sở lưu trú/tour, báo giá gian lận hoặc lừa chuyển khoản.",
  },
  {
    id: "inappropriate",
    title: "Nội dung nhạy cảm, bạo lực hoặc không phù hợp",
    desc: "Hình ảnh phản cảm, bạo lực hoặc vi phạm thuần phong mỹ tục.",
  },
  {
    id: "harassment",
    title: "Quấy rối, đe dọa hoặc bắt nạt cá nhân",
    desc: "Tiết lộ thông tin riêng tư, công kích hoặc đe dọa người dùng khác.",
  },
  {
    id: "other",
    title: "Lý do vi phạm khác",
    desc: "Các hành vi không phù hợp với tiêu chuẩn cộng đồng du lịch văn minh.",
  },
];

/**
 * BottomSheet Báo cáo bài viết hoặc bình luận vi phạm (gửi thẳng về Admin kiểm duyệt).
 * target = { type: 'post' | 'comment', id: number, excerpt?: string, authorName?: string }
 */
export default function ReportContentModal({ visible, target, onClose }) {
  const [selectedCategory, setSelectedCategory] = useState("hate_speech");
  const [details, setDetails] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [submittedMessage, setSubmittedMessage] = useState("");

  useEffect(() => {
    if (visible) {
      setSelectedCategory("hate_speech");
      setDetails("");
      setErrorMsg("");
      setSubmittedMessage("");
      setIsSubmitting(false);
    }
  }, [visible, target?.id, target?.type]);

  const handleSubmit = async () => {
    if (!target?.id || !target?.type || isSubmitting) return;
    setErrorMsg("");
    setIsSubmitting(true);
    try {
      const res = await socialService.reportContent({
        reportable_type: target.type,
        reportable_id: target.id,
        category: selectedCategory,
        details,
      });
      setSubmittedMessage(res.message);
    } catch (err) {
      setErrorMsg(err?.message || "Không thể gửi báo cáo lúc này. Vui lòng thử lại.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const targetTitle = target?.type === "comment" ? "Báo cáo bình luận" : "Báo cáo bài viết";

  return (
    <SnappyBottomSheet visible={visible} onClose={onClose} heightPercent={0.86}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.flagIconBox}>
            <Flag size={16} color="#E11D48" />
          </View>
          <AppText style={styles.headerTitle}>{targetTitle}</AppText>
        </View>
        <Pressable
          onPress={onClose}
          hitSlop={10}
          style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
          accessibilityLabel="Đóng biểu mẫu báo cáo"
        >
          <X size={20} color="#475569" />
        </Pressable>
      </View>

      {submittedMessage ? (
        <View style={styles.successBox}>
          <View style={styles.successIconWrap}>
            <CheckCircle2 size={36} color="#059669" />
          </View>
          <AppText style={styles.successTitle}>Đã gửi báo cáo thành công</AppText>
          <AppText style={styles.successDesc}>{submittedMessage}</AppText>
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.doneBtn, pressed && styles.pressed]}
          >
            <AppText style={styles.doneBtnText}>Đóng</AppText>
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {target?.excerpt ? (
              <View style={styles.previewBox}>
                <AppText style={styles.previewLabel}>
                  Nội dung của {target.authorName || "người dùng"}:
                </AppText>
                <AppText style={styles.previewText} numberOfLines={2}>
                  “{target.excerpt}”
                </AppText>
              </View>
            ) : null}

            <AppText style={styles.sectionLabel}>Chọn lý do báo cáo</AppText>

            <View style={styles.scenariosList}>
              {REPORT_SCENARIOS.map((item) => {
                const active = selectedCategory === item.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setSelectedCategory(item.id)}
                    style={({ pressed }) => [
                      styles.scenarioCard,
                      active && styles.scenarioCardActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={[styles.radioOuter, active && styles.radioOuterActive]}>
                      {active ? <View style={styles.radioInner} /> : null}
                    </View>
                    <View style={styles.scenarioBody}>
                      <AppText style={[styles.scenarioTitle, active && styles.scenarioTitleActive]}>
                        {item.title}
                      </AppText>
                      <AppText style={styles.scenarioDesc}>{item.desc}</AppText>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.noteSection}>
              <AppText style={styles.sectionLabel}>Mô tả chi tiết thêm (không bắt buộc)</AppText>
              <TextInput
                value={details}
                onChangeText={setDetails}
                placeholder="Cung cấp thêm thông tin để quản trị viên xem xét nhanh hơn..."
                placeholderTextColor="#94A3B8"
                multiline
                maxLength={500}
                style={styles.noteInput}
                textAlignVertical="top"
              />
            </View>

            {errorMsg ? (
              <View style={styles.errorBanner}>
                <ShieldAlert size={16} color="#BE123C" />
                <AppText style={styles.errorText}>{errorMsg}</AppText>
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              onPress={handleSubmit}
              disabled={isSubmitting}
              style={({ pressed }) => [
                styles.submitBtn,
                isSubmitting && styles.submitBtnDisabled,
                pressed && !isSubmitting && styles.pressed,
              ]}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Flag size={16} color="#FFFFFF" />
                  <AppText style={styles.submitBtnText}>Gửi báo cáo cho Quản trị viên</AppText>
                </>
              )}
            </Pressable>
          </View>
        </>
      )}
    </SnappyBottomSheet>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  flagIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "#FFF1F2",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: {
    opacity: 0.78,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing.md,
    gap: 12,
    paddingBottom: 24,
  },
  previewBox: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 12,
    gap: 3,
  },
  previewLabel: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#64748B",
  },
  previewText: {
    fontSize: 13.5,
    color: "#334155",
    fontStyle: "italic",
    lineHeight: 19,
  },
  sectionLabel: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#0F172A",
  },
  scenariosList: {
    gap: 8,
  },
  scenarioCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 11,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
  },
  scenarioCardActive: {
    borderColor: "#E11D48",
    backgroundColor: "#FFF1F2",
  },
  radioOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  radioOuterActive: {
    borderColor: "#E11D48",
  },
  radioInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#E11D48",
  },
  scenarioBody: {
    flex: 1,
    gap: 2,
  },
  scenarioTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#0F172A",
  },
  scenarioTitleActive: {
    color: "#9F1239",
  },
  scenarioDesc: {
    fontSize: 12,
    color: "#64748B",
    lineHeight: 17,
  },
  noteSection: {
    gap: 8,
    marginTop: 4,
  },
  noteInput: {
    minHeight: 84,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    padding: 12,
    fontSize: 14,
    color: "#0F172A",
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#FFF1F2",
    borderWidth: 1,
    borderColor: "#FECDD3",
  },
  errorText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "600",
    color: "#BE123C",
  },
  footer: {
    paddingHorizontal: spacing.md,
    paddingTop: 10,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    backgroundColor: "#FFFFFF",
  },
  submitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 48,
    borderRadius: radius.lg,
    backgroundColor: "#E11D48",
  },
  submitBtnDisabled: {
    opacity: 0.65,
  },
  submitBtnText: {
    fontSize: 14.5,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  successBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: 12,
  },
  successIconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "#ECFDF5",
    alignItems: "center",
    justifyContent: "center",
  },
  successTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
  },
  successDesc: {
    fontSize: 14,
    color: "#475569",
    textAlign: "center",
    lineHeight: 21,
  },
  doneBtn: {
    marginTop: 8,
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: radius.full,
    backgroundColor: colors.brandPrimary,
  },
  doneBtnText: {
    fontSize: 14.5,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
