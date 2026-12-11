import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  MapPin,
  MessageSquareText,
  Send,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { colors, radius, spacing } from "../../../theme/tokens";
import { mobileQueryKeys } from "../../../lib/queryClient";
import bookingService from "../services/bookingService";
import { getReviewConfigForServiceType } from "../models/reviewAspectConfig";
import { getServiceTypeLabel } from "../../explore/models/exploreModel";

function formatShortDate(isoDate) {
  if (!isoDate) return "";
  const parts = String(isoDate).slice(0, 10).split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : String(isoDate);
}

/**
 * Full-page dedicated screen for writing or editing a service review after trip completion.
 * Uses the AI-first UX: one main general review box + optional aspect boxes filtered by service type.
 */
export default function WriteReviewScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  const booking = route?.params?.booking || null;
  const service = route?.params?.service || booking?.service || null;
  const existingReview = route?.params?.existingReview || null;
  const isEditing = Boolean(existingReview?.id);

  const serviceType = service?.type || "hotel";
  const reviewConfig = useMemo(() => getReviewConfigForServiceType(serviceType), [serviceType]);

  const initialAspectComments = useMemo(() => {
    const map = {};
    const existingMap = existingReview?.aspect_comments || {};
    reviewConfig.aspects.forEach((item) => {
      map[item.key] = typeof existingMap[item.key] === "string" ? existingMap[item.key] : "";
    });
    return map;
  }, [existingReview, reviewConfig]);

  const [content, setContent] = useState(existingReview?.content || "");
  const [aspectComments, setAspectComments] = useState(initialAspectComments);
  const [isRecommended, setIsRecommended] = useState(
    existingReview?.is_recommended !== undefined ? Boolean(existingReview.is_recommended) : true,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const coverUrl =
    service?.cover_image ||
    service?.media?.find((m) => m.is_cover)?.url ||
    service?.media?.[0]?.url ||
    null;

  const filledAspectCount = useMemo(
    () =>
      reviewConfig.aspects.filter(
        (item) => String(aspectComments[item.key] || "").trim().length > 0,
      ).length,
    [aspectComments, reviewConfig],
  );

  const totalTextLength = useMemo(() => {
    const parts = [content.trim()];
    reviewConfig.aspects.forEach((item) => {
      const val = String(aspectComments[item.key] || "").trim();
      if (val) parts.push(val);
    });
    return parts.filter(Boolean).join(" ").length;
  }, [content, aspectComments, reviewConfig]);

  const canSubmit = !isSubmitting && totalTextLength >= 10 && Boolean(booking?.id);

  const handleAspectChange = (aspectKey, value) => {
    setAspectComments((prev) => ({ ...prev, [aspectKey]: value }));
    if (errorMsg) setErrorMsg("");
  };

  const handleSubmit = async () => {
    if (!booking?.id || isSubmitting) return;

    if (totalTextLength < 10) {
      setErrorMsg("Vui lòng chia sẻ trải nghiệm tối thiểu 10 ký tự trước khi gửi đánh giá.");
      return;
    }

    const cleanedAspects = {};
    reviewConfig.aspects.forEach((item) => {
      const val = String(aspectComments[item.key] || "").trim();
      if (val) {
        cleanedAspects[item.key] = val;
      }
    });

    setIsSubmitting(true);
    setErrorMsg("");

    try {
      const res = await bookingService.submitReview(booking.id, {
        content: content.trim(),
        aspect_comments: cleanedAspects,
        is_recommended: isRecommended,
      });

      if (service?.id) {
        queryClient.invalidateQueries({ queryKey: mobileQueryKeys.serviceDetail(service.id) });
      }
      queryClient.invalidateQueries({ queryKey: ["mobile", "bookings"] });

      Alert.alert(
        isEditing ? "Đã cập nhật đánh giá" : "Cảm ơn bạn đã đánh giá!",
        res?.message ||
          "Chia sẻ của bạn đã được ghi nhận và giúp cộng đồng du lịch lựa chọn tốt hơn.",
        [
          {
            text: "Hoàn tất",
            onPress: () => navigation.goBack(),
          },
        ],
      );
    } catch (err) {
      const serverMsg =
        err?.response?.data?.message ||
        err?.message ||
        "Không thể gửi đánh giá lúc này. Vui lòng thử lại.";
      setErrorMsg(serverMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const dateRangeLabel = booking?.start_date
    ? booking?.end_date && booking.end_date !== booking.start_date
      ? `${formatShortDate(booking.start_date)} – ${formatShortDate(booking.end_date)}`
      : formatShortDate(booking.start_date)
    : "";

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <StatusBar style="dark" />

      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          disabled={isSubmitting}
          accessibilityLabel="Quay lại"
        >
          <ArrowLeft size={20} color={colors.inkPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <AppText style={styles.headerTitle}>
            {isEditing ? "Chỉnh sửa đánh giá" : "Viết đánh giá dịch vụ"}
          </AppText>
          {booking?.booking_code ? (
            <AppText style={styles.headerSubtitle}>Mã đơn {booking.booking_code}</AppText>
          ) : null}
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 16) + 96 },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Thẻ thông tin dịch vụ */}
          <View style={styles.serviceCard}>
            {coverUrl ? (
              <Image source={{ uri: coverUrl }} style={styles.serviceThumb} />
            ) : (
              <View style={styles.serviceThumbFallback}>
                <MessageSquareText size={22} color={colors.brandPrimary} />
              </View>
            )}
            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.typePill}>
                <AppText style={styles.typePillText}>{getServiceTypeLabel(serviceType)}</AppText>
              </View>
              <AppText style={styles.serviceName} numberOfLines={2}>
                {service?.name || "Dịch vụ du lịch"}
              </AppText>
              {service?.location?.name ? (
                <View style={styles.metaLine}>
                  <MapPin size={12} color={colors.inkSubtle} />
                  <AppText style={styles.metaText} numberOfLines={1}>
                    {service.location.name}
                  </AppText>
                </View>
              ) : null}
              {dateRangeLabel ? (
                <View style={styles.metaLine}>
                  <Calendar size={12} color={colors.inkSubtle} />
                  <AppText style={styles.metaText}>{dateRangeLabel}</AppText>
                </View>
              ) : null}
            </View>
          </View>

          {/* Ô đánh giá chính mặc định (GENERAL) */}
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <AppText style={styles.sectionTitle}>Trải nghiệm tổng quan</AppText>
              <View style={styles.requiredTag}>
                <AppText style={styles.requiredTagText}>Mục chính</AppText>
              </View>
            </View>
            <AppText style={styles.sectionDesc}>
              Kể lại cảm nhận thật của bạn sau chuyến đi. Chia sẻ chi tiết sẽ rất hữu ích cho những
              du khách đến sau.
            </AppText>

            <TextInput
              value={content}
              onChangeText={(val) => {
                setContent(val);
                if (errorMsg) setErrorMsg("");
              }}
              multiline
              numberOfLines={5}
              maxLength={2000}
              editable={!isSubmitting}
              placeholder={reviewConfig.mainPlaceholder}
              placeholderTextColor="#94A3B8"
              style={styles.mainTextArea}
              textAlignVertical="top"
            />
            <View style={styles.counterRow}>
              <AppText style={styles.counterHint}>
                {totalTextLength < 10
                  ? `Cần thêm ít nhất ${10 - totalTextLength} ký tự`
                  : "Nội dung đã đủ chi tiết để gửi"}
              </AppText>
              <AppText style={styles.counterText}>{content.length}/2000</AppText>
            </View>
          </View>

          {/* Các ô khía cạnh khuyến khích (tùy chọn — lọc theo services.type) */}
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <AppText style={styles.sectionTitle}>Chi tiết theo từng khía cạnh</AppText>
              <AppText style={styles.optionalTag}>
                {filledAspectCount > 0
                  ? `Đã điền ${filledAspectCount}/${reviewConfig.aspects.length}`
                  : "Tùy chọn"}
              </AppText>
            </View>
            <AppText style={styles.sectionDesc}>
              Bạn có thể viết thêm cảm nhận vào các mục dưới đây hoặc bỏ qua nếu đã nêu ở phần tổng
              quan.
            </AppText>

            <View style={styles.aspectList}>
              {reviewConfig.aspects.map((aspect) => {
                const value = aspectComments[aspect.key] || "";
                const isFilled = value.trim().length > 0;
                return (
                  <View
                    key={aspect.key}
                    style={[styles.aspectBox, isFilled && styles.aspectBoxFilled]}
                  >
                    <View style={styles.aspectLabelRow}>
                      <AppText style={styles.aspectLabel}>{aspect.label}</AppText>
                      {isFilled ? <CheckCircle2 size={14} color="#059669" /> : null}
                    </View>
                    <TextInput
                      value={value}
                      onChangeText={(val) => handleAspectChange(aspect.key, val)}
                      multiline
                      maxLength={600}
                      editable={!isSubmitting}
                      placeholder={aspect.placeholder}
                      placeholderTextColor="#94A3B8"
                      style={styles.aspectInput}
                      textAlignVertical="top"
                    />
                  </View>
                );
              })}
            </View>
          </View>

          {/* Gợi ý giới thiệu dịch vụ */}
          <View style={styles.card}>
            <AppText style={styles.sectionTitle}>Bạn có giới thiệu dịch vụ này?</AppText>
            <View style={styles.recommendRow}>
              <Pressable
                onPress={() => setIsRecommended(true)}
                disabled={isSubmitting}
                style={[styles.recBtn, isRecommended && styles.recBtnYesActive]}
              >
                <ThumbsUp size={16} color={isRecommended ? "#047857" : colors.inkMuted} />
                <AppText style={[styles.recBtnText, isRecommended && { color: "#047857" }]}>
                  Có, rất đáng thử
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => setIsRecommended(false)}
                disabled={isSubmitting}
                style={[styles.recBtn, !isRecommended && styles.recBtnNoActive]}
              >
                <ThumbsDown size={16} color={!isRecommended ? "#BE123C" : colors.inkMuted} />
                <AppText style={[styles.recBtnText, !isRecommended && { color: "#BE123C" }]}>
                  Chưa hài lòng
                </AppText>
              </Pressable>
            </View>
          </View>

          {errorMsg ? (
            <View style={styles.errorBox}>
              <AppText style={styles.errorText}>{errorMsg}</AppText>
            </View>
          ) : null}
        </ScrollView>

        {/* Thanh gửi cố định dưới cùng */}
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) + 4 }]}>
          <Pressable
            onPress={handleSubmit}
            disabled={!canSubmit}
            style={[styles.submitBtn, !canSubmit && styles.submitBtnDisabled]}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Send size={16} color="#FFFFFF" />
                <AppText style={styles.submitBtnText}>
                  {isEditing ? "Lưu cập nhật đánh giá" : "Gửi đánh giá"}
                </AppText>
              </>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.inkPrimary,
  },
  headerSubtitle: {
    fontSize: 12,
    color: colors.inkSubtle,
    marginTop: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing.md,
    gap: 14,
  },
  serviceCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
  },
  serviceThumb: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: "#E2E8F0",
  },
  serviceThumbFallback: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: "#E0F2FE",
    alignItems: "center",
    justifyContent: "center",
  },
  typePill: {
    alignSelf: "flex-start",
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  typePillText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.brandPrimary,
  },
  serviceName: {
    fontSize: 14.5,
    fontWeight: "700",
    color: colors.inkPrimary,
    lineHeight: 20,
  },
  metaLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaText: {
    fontSize: 12,
    color: colors.inkSubtle,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 14,
    gap: 10,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.inkPrimary,
  },
  requiredTag: {
    backgroundColor: "#F0F9FF",
    borderWidth: 1,
    borderColor: "#BAE6FD",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  requiredTagText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.brandPrimary,
  },
  optionalTag: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.inkSubtle,
  },
  sectionDesc: {
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.inkSubtle,
  },
  mainTextArea: {
    minHeight: 118,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    lineHeight: 21,
    color: colors.inkPrimary,
    backgroundColor: "#F8FAFC",
  },
  counterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  counterHint: {
    fontSize: 11.5,
    color: colors.inkSubtle,
  },
  counterText: {
    fontSize: 11.5,
    fontWeight: "600",
    color: colors.inkSubtle,
  },
  aspectList: {
    gap: 10,
  },
  aspectBox: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 10,
    backgroundColor: "#F8FAFC",
    gap: 6,
  },
  aspectBoxFilled: {
    borderColor: "#A7F3D0",
    backgroundColor: "#F0FDF4",
  },
  aspectLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  aspectLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.inkPrimary,
  },
  aspectInput: {
    minHeight: 46,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.inkPrimary,
    paddingVertical: 2,
  },
  recommendRow: {
    flexDirection: "row",
    gap: 10,
  },
  recBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
  },
  recBtnYesActive: {
    backgroundColor: "#ECFDF5",
    borderColor: "#6EE7B7",
  },
  recBtnNoActive: {
    backgroundColor: "#FFF1F2",
    borderColor: "#FECDD3",
  },
  recBtnText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.inkBody,
  },
  errorBox: {
    backgroundColor: "#FFF1F2",
    borderWidth: 1,
    borderColor: "#FECDD3",
    borderRadius: 12,
    padding: 12,
  },
  errorText: {
    fontSize: 13,
    color: "#BE123C",
    fontWeight: "600",
  },
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    paddingHorizontal: spacing.md,
    paddingTop: 12,
  },
  submitBtn: {
    minHeight: 48,
    borderRadius: radius.lg,
    backgroundColor: colors.brandPrimary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  submitBtnDisabled: {
    backgroundColor: "#94A3B8",
  },
  submitBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
