import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import {
  ArrowLeft,
  Bell,
  CalendarCheck,
  CheckCheck,
  Gift,
  LogIn,
  ShieldAlert,
} from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { useAuth } from "../../../hooks/useAuth";
import { echo } from "../../../lib/echo";
import { colors, radius, spacing } from "../../../theme/tokens";
import { formatRelativeTime } from "../../explore/models/exploreModel";
import systemNotificationApi from "../services/systemNotificationApi";

const CATEGORIES = [
  { id: "all", label: "Tất cả" },
  { id: "booking", label: "Đơn hàng" },
  { id: "coupon", label: "Ưu đãi" },
  { id: "moderation", label: "Kiểm duyệt" },
];

function getCategoryVisual(category) {
  if (category === "booking") {
    return { bg: "#E0F2FE", color: "#0284C7", Icon: CalendarCheck };
  }
  if (category === "coupon") {
    return { bg: "#FFF7ED", color: "#EA580C", Icon: Gift };
  }
  if (category === "moderation") {
    return { bg: "#FEF2F2", color: "#DC2626", Icon: ShieldAlert };
  }
  return { bg: "#F1F5F9", color: "#475569", Icon: Bell };
}

export default function SystemNotificationsScreen({ navigation }) {
  const { isAuthenticated, user } = useAuth();
  const [category, setCategory] = useState("all");
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadList = useCallback(
    async (refresh = false) => {
      if (!isAuthenticated) {
        setIsLoading(false);
        return;
      }
      if (refresh) setIsRefreshing(true);
      else setIsLoading(true);
      try {
        const res = await systemNotificationApi.list({ category });
        setItems(res.items);
        setUnreadCount(res.unreadCount);
      } catch {
        // Giữ nguyên dữ liệu hiện có nếu mạng chập chờn
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [category, isAuthenticated],
  );

  useEffect(() => {
    loadList(false);
  }, [loadList]);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) return undefined;
    const channel = echo.private(`user.${user.id}`);
    const handleNew = (payload) => {
      if (typeof payload?.unread_count === "number") {
        setUnreadCount(payload.unread_count);
      }
      if (payload?.notification) {
        const incoming = payload.notification;
        if (category === "all" || incoming.category === category) {
          setItems((prev) => {
            if (prev.some((n) => n.id === incoming.id)) return prev;
            return [incoming, ...prev];
          });
        }
      }
    };
    channel.listen(".system.notification.created", handleNew);
    return () => {
      channel.stopListening(".system.notification.created", handleNew);
    };
  }, [isAuthenticated, user?.id, category]);

  const handleMarkAllRead = async () => {
    if (unreadCount <= 0) return;
    setUnreadCount(0);
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    try {
      await systemNotificationApi.markAllRead();
    } catch {
      loadList(true);
    }
  };

  const handlePressItem = async (item) => {
    if (!item.is_read) {
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
      systemNotificationApi.markRead(item.id).catch(() => {});
    }

    const bookingId = item?.data?.booking_id;
    if (bookingId) {
      navigation.navigate("BookingDetail", { bookingId });
      return;
    }
    if (item.category === "coupon") {
      navigation.navigate("Profile");
      return;
    }
    if (item.category === "moderation") {
      navigation.navigate("SocialApp");
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          hitSlop={10}
          accessibilityLabel="Quay lại"
        >
          <ArrowLeft size={21} color="#0F172A" />
        </Pressable>
        <View style={styles.headerTitleWrap}>
          <AppText style={styles.headerTitle}>Thông báo</AppText>
          {unreadCount > 0 ? (
            <View style={styles.unreadPill}>
              <AppText style={styles.unreadPillText}>{unreadCount}</AppText>
            </View>
          ) : null}
        </View>
        {isAuthenticated && unreadCount > 0 ? (
          <Pressable
            onPress={handleMarkAllRead}
            style={({ pressed }) => [styles.readAllBtn, pressed && styles.pressed]}
            accessibilityLabel="Đánh dấu đọc tất cả"
          >
            <CheckCheck size={16} color={colors.brandPrimary} />
            <AppText style={styles.readAllText}>Đọc hết</AppText>
          </Pressable>
        ) : (
          <View style={{ width: 64 }} />
        )}
      </View>

      {!isAuthenticated ? (
        <View style={styles.gateBox}>
          <View style={styles.gateIcon}>
            <Bell size={28} color={colors.brandPrimary} />
          </View>
          <AppText style={styles.gateTitle}>Đăng nhập để xem thông báo</AppText>
          <AppText style={styles.gateDesc}>
            Nhận cập nhật trạng thái đơn đặt chỗ, mã giảm giá tặng riêng và kết quả kiểm duyệt cộng
            đồng.
          </AppText>
          <Pressable
            onPress={() => navigation.navigate("Auth", { initialMode: "login" })}
            style={styles.gateBtn}
          >
            <LogIn size={17} color="#FFFFFF" />
            <AppText style={styles.gateBtnText}>Đăng nhập ngay</AppText>
          </Pressable>
        </View>
      ) : (
        <>
          {/* Thanh lọc danh mục */}
          <View style={styles.filterBar}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterScroll}
            >
              {CATEGORIES.map((c) => {
                const active = category === c.id;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => setCategory(c.id)}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                  >
                    <AppText style={[styles.filterText, active && styles.filterTextActive]}>
                      {c.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {isLoading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={colors.brandPrimary} />
            </View>
          ) : (
            <FlatList
              data={items}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={styles.listContent}
              refreshControl={
                <RefreshControl refreshing={isRefreshing} onRefresh={() => loadList(true)} />
              }
              renderItem={({ item }) => {
                const { bg, color, Icon } = getCategoryVisual(item.category);
                return (
                  <Pressable
                    onPress={() => handlePressItem(item)}
                    style={({ pressed }) => [
                      styles.card,
                      !item.is_read && styles.cardUnread,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={[styles.iconBox, { backgroundColor: bg }]}>
                      <Icon size={19} color={color} />
                    </View>
                    <View style={styles.cardBody}>
                      <View style={styles.cardTopRow}>
                        <AppText style={styles.cardTitle} numberOfLines={2}>
                          {item.title}
                        </AppText>
                        {!item.is_read ? <View style={styles.unreadDot} /> : null}
                      </View>
                      <AppText style={styles.cardDesc}>{item.body}</AppText>
                      <AppText style={styles.cardTime}>
                        {formatRelativeTime(item.created_at)}
                      </AppText>
                    </View>
                  </Pressable>
                );
              }}
              ListEmptyComponent={
                <View style={styles.emptyBox}>
                  <View style={styles.emptyIcon}>
                    <Bell size={26} color="#94A3B8" />
                  </View>
                  <AppText style={styles.emptyTitle}>Chưa có thông báo nào</AppText>
                  <AppText style={styles.emptyDesc}>
                    Các thông báo về đơn đặt chỗ, ưu đãi độc quyền và kiểm duyệt sẽ xuất hiện tại
                    đây.
                  </AppText>
                </View>
              }
            />
          )}
        </>
      )}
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
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    height: 54,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
  },
  headerTitleWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A",
  },
  unreadPill: {
    backgroundColor: "#EF4444",
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: radius.full,
  },
  unreadPillText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  readAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: "#F0F9FF",
  },
  readAllText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.brandPrimary,
  },
  pressed: {
    opacity: 0.78,
  },
  filterBar: {
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    paddingVertical: 10,
  },
  filterScroll: {
    paddingHorizontal: spacing.md,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: "#F1F5F9",
  },
  filterChipActive: {
    backgroundColor: colors.brandPrimary,
  },
  filterText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
  },
  filterTextActive: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  centerBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    padding: spacing.md,
    gap: 10,
    paddingBottom: 32,
  },
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  cardUnread: {
    backgroundColor: "#F0F9FF",
    borderColor: "#BAE6FD",
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    shrink: 0,
  },
  cardBody: {
    flex: 1,
    gap: 4,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  cardTitle: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: "800",
    color: "#0F172A",
    lineHeight: 20,
  },
  unreadDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: colors.brandPrimary,
    marginTop: 5,
  },
  cardDesc: {
    fontSize: 13.5,
    color: "#334155",
    lineHeight: 19.5,
  },
  cardTime: {
    fontSize: 11.5,
    color: "#94A3B8",
    marginTop: 2,
  },
  emptyBox: {
    alignItems: "center",
    paddingVertical: 64,
    paddingHorizontal: spacing.xl,
    gap: 10,
  },
  emptyIcon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  emptyDesc: {
    fontSize: 13.5,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 20,
  },
  gateBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: 12,
  },
  gateIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#E0F2FE",
    alignItems: "center",
    justifyContent: "center",
  },
  gateTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
  },
  gateDesc: {
    fontSize: 14,
    color: "#475569",
    textAlign: "center",
    lineHeight: 21,
  },
  gateBtn: {
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 13,
    borderRadius: radius.full,
    backgroundColor: colors.brandPrimary,
  },
  gateBtnText: {
    fontSize: 14.5,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
