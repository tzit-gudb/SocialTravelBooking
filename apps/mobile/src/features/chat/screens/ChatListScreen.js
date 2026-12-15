import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useFocusEffect } from "@react-navigation/native";
import { ArrowLeft, BadgeCheck, Building2, LogIn, MessageCircle } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { useAuth } from "../../../hooks/useAuth";
import { echo } from "../../../lib/echo";
import { colors, radius, spacing } from "../../../theme/tokens";
import { formatRelativeTime } from "../../explore/models/exploreModel";
import chatApi from "../services/chatApi";

export default function ChatListScreen({ navigation }) {
  const { isAuthenticated, user } = useAuth();
  const [conversations, setConversations] = useState([]);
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
        const res = await chatApi.listConversations();
        setConversations(res.items);
      } catch {
        // Giữ nguyên state hiện tại
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [isAuthenticated],
  );

  useFocusEffect(
    useCallback(() => {
      loadList(false);
    }, [loadList]),
  );

  useEffect(() => {
    if (!isAuthenticated || !user?.id) return undefined;
    const channel = echo.private(`user.${user.id}`);
    const handleNewMsg = () => {
      loadList(true);
    };
    channel.listen(".chat.message.sent", handleNewMsg);
    return () => {
      channel.stopListening(".chat.message.sent", handleNewMsg);
    };
  }, [isAuthenticated, user?.id, loadList]);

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
        <AppText style={styles.headerTitle}>Tin nhắn với Nhà cung cấp</AppText>
        <View style={{ width: 38 }} />
      </View>

      {!isAuthenticated ? (
        <View style={styles.gateBox}>
          <View style={styles.gateIcon}>
            <MessageCircle size={28} color={colors.brandPrimary} />
          </View>
          <AppText style={styles.gateTitle}>Đăng nhập để xem tin nhắn</AppText>
          <AppText style={styles.gateDesc}>
            Toàn bộ đoạn hội thoại trao đổi với khách sạn, nhà hàng và đối tác lữ hành sẽ được lưu
            tại đây.
          </AppText>
          <Pressable
            onPress={() => navigation.navigate("Auth", { initialMode: "login" })}
            style={styles.gateBtn}
          >
            <LogIn size={17} color="#FFFFFF" />
            <AppText style={styles.gateBtnText}>Đăng nhập ngay</AppText>
          </Pressable>
        </View>
      ) : isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.brandPrimary} />
        </View>
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={() => loadList(true)} />
          }
          renderItem={({ item }) => {
            const unread = Number(item.unread_count || 0);
            const name = item.provider?.business_name || "Nhà cung cấp";
            return (
              <Pressable
                onPress={() =>
                  navigation.navigate("ChatConversation", {
                    conversationId: item.id,
                    provider: item.provider,
                    service: item.service,
                  })
                }
                style={({ pressed }) => [
                  styles.row,
                  unread > 0 && styles.rowUnread,
                  pressed && styles.pressed,
                ]}
              >
                {item.provider?.avatar_url ? (
                  <Image source={{ uri: item.provider.avatar_url }} style={styles.avatar} />
                ) : (
                  <View style={styles.avatarFallback}>
                    <Building2 size={22} color={colors.brandPrimary} />
                  </View>
                )}

                <View style={styles.rowBody}>
                  <View style={styles.topLine}>
                    <View style={styles.nameWrap}>
                      <AppText style={styles.name} numberOfLines={1}>
                        {name}
                      </AppText>
                      {item.provider?.is_verified ? <BadgeCheck size={14} color="#10B981" /> : null}
                    </View>
                    <AppText style={styles.time}>
                      {formatRelativeTime(item.last_message_at || item.updated_at)}
                    </AppText>
                  </View>

                  {item.service?.name ? (
                    <AppText style={styles.serviceHint} numberOfLines={1}>
                      Dịch vụ: {item.service.name}
                    </AppText>
                  ) : null}

                  <View style={styles.bottomLine}>
                    <AppText
                      style={[styles.preview, unread > 0 && styles.previewUnread]}
                      numberOfLines={1}
                    >
                      {item.last_message_preview || "Bắt đầu cuộc trò chuyện..."}
                    </AppText>
                    {unread > 0 ? (
                      <View style={styles.badge}>
                        <AppText style={styles.badgeText}>{unread > 99 ? "99+" : unread}</AppText>
                      </View>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <View style={styles.emptyIcon}>
                <MessageCircle size={28} color="#94A3B8" />
              </View>
              <AppText style={styles.emptyTitle}>Chưa có đoạn trò chuyện nào</AppText>
              <AppText style={styles.emptyDesc}>
                Mở bất kỳ dịch vụ nào và nhấn nút “Nhắn tin” trên thẻ Nhà cung cấp để hỏi trực tiếp
                về phòng, lịch trình hoặc ưu đãi!
              </AppText>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    height: 54,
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
  headerTitle: {
    fontSize: 16.5,
    fontWeight: "800",
    color: "#0F172A",
  },
  pressed: {
    opacity: 0.78,
  },
  centerBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    paddingBottom: 32,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  rowUnread: {
    backgroundColor: "#F0F9FF",
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  avatarFallback: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#E0F2FE",
    alignItems: "center",
    justifyContent: "center",
  },
  rowBody: {
    flex: 1,
    gap: 3,
  },
  topLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  nameWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flex: 1,
  },
  name: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
    flexShrink: 1,
  },
  time: {
    fontSize: 11.5,
    color: "#94A3B8",
  },
  serviceHint: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.brandPrimary,
  },
  bottomLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 1,
  },
  preview: {
    flex: 1,
    fontSize: 13.5,
    color: "#64748B",
  },
  previewUnread: {
    fontWeight: "700",
    color: "#0F172A",
  },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  emptyBox: {
    alignItems: "center",
    paddingVertical: 64,
    paddingHorizontal: spacing.xl,
    gap: 10,
  },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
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
