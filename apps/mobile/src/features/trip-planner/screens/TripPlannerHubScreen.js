import React, { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ArrowLeft,
  Calendar,
  ChevronRight,
  Compass,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import FloatingToast from "../../../components/common/FloatingToast";
import Skeleton from "../../../components/common/Skeleton";
import { useAuth } from "../../../hooks/useAuth";
import { colors, radius, spacing } from "../../../theme/tokens";
import { formatDateRangeVi, formatVndShort } from "../models/tripPlannerModel";
import tripPlannerApi from "../services/tripPlannerApi";

/**
 * Màn hình 1: Hub "Tạo lịch trình du lịch"
 * - Giới thiệu ngắn gọn, thân thiện với du khách (0 thuật ngữ kỹ thuật).
 * - 2 nút hành động chính: "Tạo lịch trình mới" và "Tạo lịch trình bằng AI".
 * - Danh sách lịch trình đã tạo của người dùng bên dưới.
 */
export default function TripPlannerHubScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useAuth();

  const [trips, setTrips] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [toast, setToast] = useState(null);

  const loadMyTrips = useCallback(async () => {
    if (!isAuthenticated) {
      setTrips([]);
      return;
    }
    setIsLoading(true);
    try {
      const res = await tripPlannerApi.listItineraries();
      setTrips(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setTrips([]);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  useFocusEffect(
    useCallback(() => {
      loadMyTrips();
    }, [loadMyTrips]),
  );

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const handleDeleteTrip = async (tripId) => {
    try {
      await tripPlannerApi.deleteItinerary(tripId);
      setTrips((prev) => prev.filter((x) => x.id !== tripId));
      setToast({ type: "info", message: "Đã xóa lịch trình." });
    } catch (err) {
      setToast({ type: "error", message: err?.message || "Không thể xóa lịch trình." });
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          accessibilityLabel="Quay lại"
        >
          <ArrowLeft size={20} color={colors.inkPrimary} />
        </Pressable>
        <AppText style={styles.topTitle}>Tạo lịch trình du lịch</AppText>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
          <View style={styles.heroBadge}>
            <Compass size={14} color={colors.brandPrimary} />
            <AppText style={styles.heroBadgeText}>Lên kế hoạch trọn chuyến đi Việt Nam</AppText>
          </View>
          <AppText style={styles.heroHeadline}>
            Lập kế hoạch gọn gàng, tối ưu cung đường & quản lý chi tiêu cùng bạn bè
          </AppText>
          <AppText style={styles.heroDesc}>
            Tự chọn điểm đến yêu thích trên bản đồ 34 tỉnh thành hoặc để trợ lý thông minh gợi ý sẵn
            lộ trình theo đúng ngân sách, sở thích và quỹ thời gian của bạn.
          </AppText>

          <View style={styles.actionStack}>
            <Pressable
              onPress={() => navigation.navigate("CreateTripForm")}
              style={({ pressed }) => [styles.primaryAction, pressed && { opacity: 0.9 }]}
            >
              <Plus size={18} color="#FFFFFF" />
              <AppText style={styles.primaryActionText}>Tạo lịch trình mới</AppText>
            </Pressable>

            <Pressable
              onPress={() => navigation.navigate("AiTripSetup")}
              style={({ pressed }) => [styles.aiAction, pressed && { opacity: 0.9 }]}
            >
              <Sparkles size={18} color={colors.brandPrimary} />
              <AppText style={styles.aiActionText}>Tạo lịch trình bằng AI</AppText>
            </Pressable>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <AppText style={styles.sectionTitle}>Lịch trình của tôi</AppText>
          <AppText style={styles.sectionCount}>
            {isAuthenticated ? `${trips.length} chuyến đi` : "Đăng nhập để đồng bộ"}
          </AppText>
        </View>

        {!isAuthenticated ? (
          <View style={styles.emptyCard}>
            <AppText style={styles.emptyTitle}>Đăng nhập để lưu và quản lý chuyến đi</AppText>
            <AppText style={styles.emptyDesc}>
              Mọi lịch trình, sổ chi tiêu nhóm và bản đồ lộ trình sẽ được đồng bộ an toàn trên tài
              khoản của bạn.
            </AppText>
            <Pressable onPress={() => navigation.navigate("Auth")} style={styles.loginBtn}>
              <AppText style={styles.loginBtnText}>Đăng nhập ngay</AppText>
            </Pressable>
          </View>
        ) : isLoading ? (
          <View style={{ gap: 10 }}>
            {[1, 2, 3].map((k) => (
              <View key={k} style={styles.tripCard}>
                <Skeleton width="68%" height={16} borderRadius={6} />
                <Skeleton width="45%" height={13} borderRadius={6} />
                <Skeleton width="82%" height={13} borderRadius={6} />
              </View>
            ))}
          </View>
        ) : trips.length === 0 ? (
          <View style={styles.emptyCard}>
            <AppText style={styles.emptyTitle}>Bạn chưa có lịch trình nào</AppText>
            <AppText style={styles.emptyDesc}>
              Bắt đầu tự thiết kế chuyến đi đầu tiên hoặc để trợ lý gợi ý lịch trình trong vài giây!
            </AppText>
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {trips.map((trip) => (
              <Pressable
                key={trip.id}
                onPress={() => navigation.navigate("TripDetail", { itineraryId: trip.id })}
                style={({ pressed }) => [
                  styles.tripCard,
                  pressed && { backgroundColor: colors.brandSubtle },
                ]}
              >
                <View style={styles.tripTop}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <AppText style={styles.tripTitle} numberOfLines={2}>
                      {trip.title}
                    </AppText>
                    <View style={styles.metaLine}>
                      <MapPin size={13} color={colors.brandPrimary} />
                      <AppText style={styles.metaText}>{trip.province_name}</AppText>
                    </View>
                    <View style={styles.metaLine}>
                      <Calendar size={13} color={colors.inkSubtle} />
                      <AppText style={styles.metaText}>
                        {formatDateRangeVi(trip.start_date, trip.end_date, trip.days_count)} ·{" "}
                        {trip.travelers_count} người
                      </AppText>
                    </View>
                  </View>

                  <Pressable
                    onPress={() => handleDeleteTrip(trip.id)}
                    style={styles.trashBtn}
                    accessibilityLabel="Xóa lịch trình"
                  >
                    <Trash2 size={16} color={colors.statusDanger} />
                  </Pressable>
                </View>

                <View style={styles.tripFooter}>
                  <AppText style={styles.tripStat}>
                    {trip.items_count || 0} điểm · {Number(trip.total_distance_km || 0).toFixed(1)}{" "}
                    km · Dự trù {formatVndShort(trip.total_estimated_cost_vnd)}
                  </AppText>
                  <ChevronRight size={17} color={colors.inkSubtle} />
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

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
  content: { padding: spacing.base, gap: spacing.lg, paddingBottom: 48 },
  heroCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.lg,
    gap: spacing.md,
  },
  heroBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.brandLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  heroBadgeText: { fontSize: 12, fontWeight: "700", color: colors.brandDark },
  heroHeadline: { fontSize: 20, lineHeight: 27, fontWeight: "700", color: colors.inkPrimary },
  heroDesc: { fontSize: 13.5, lineHeight: 20, color: colors.inkBody },
  actionStack: { gap: 10, marginTop: 4 },
  primaryAction: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.brandPrimary,
    minHeight: 48,
    borderRadius: radius.lg,
  },
  primaryActionText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  aiAction: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.brandSubtle,
    borderWidth: 1.5,
    borderColor: colors.brandPrimary,
    minHeight: 48,
    borderRadius: radius.lg,
  },
  aiActionText: { color: colors.brandPrimary, fontSize: 15, fontWeight: "700" },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: { fontSize: 16.5, fontWeight: "700", color: colors.inkPrimary },
  sectionCount: { fontSize: 12.5, color: colors.inkSubtle, fontWeight: "600" },
  emptyCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.xl,
    alignItems: "center",
    gap: spacing.sm,
  },
  emptyTitle: { fontSize: 15.5, fontWeight: "700", color: colors.inkPrimary, textAlign: "center" },
  emptyDesc: { fontSize: 13.5, lineHeight: 20, color: colors.inkSubtle, textAlign: "center" },
  loginBtn: {
    marginTop: 6,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.lg,
    minHeight: 44,
    borderRadius: radius.lg,
    justifyContent: "center",
  },
  loginBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  tripCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.base,
    gap: 10,
  },
  tripTop: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  tripTitle: { fontSize: 15.5, fontWeight: "700", color: colors.inkPrimary, lineHeight: 21 },
  metaLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  metaText: { fontSize: 12.5, color: colors.inkSubtle, fontWeight: "500" },
  trashBtn: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  tripFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingTop: 10,
  },
  tripStat: { fontSize: 12.5, fontWeight: "600", color: colors.inkBody },
});
