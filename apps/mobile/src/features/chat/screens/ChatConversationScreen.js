import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { ArrowLeft, BadgeCheck, Building2, Compass, Send } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { useAuth } from "../../../hooks/useAuth";
import { echo } from "../../../lib/echo";
import { colors, radius, spacing } from "../../../theme/tokens";
import { formatCurrencyVnd } from "../../explore/models/exploreModel";
import chatApi from "../services/chatApi";

function formatMsgTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

export default function ChatConversationScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const initialConvId = route?.params?.conversationId || null;
  const paramProvider = route?.params?.provider || null;
  const paramService = route?.params?.service || null;

  const [conversationId, setConversationId] = useState(initialConvId);
  const [conversation, setConversation] = useState(
    paramProvider ? { provider: paramProvider, service: paramService } : null,
  );
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);

  const listRef = useRef(null);
  const convIdRef = useRef(conversationId);
  convIdRef.current = conversationId;
  const pendingServiceAttachRef = useRef(paramService?.id || null);

  const bootstrap = useCallback(async () => {
    setIsLoading(true);
    try {
      let targetId = initialConvId;
      if (!targetId && paramProvider?.id) {
        const opened = await chatApi.openConversation({
          providerId: paramProvider.id,
          serviceId: paramService?.id || null,
        });
        if (opened?.id) {
          targetId = opened.id;
          setConversationId(opened.id);
          setConversation(opened);
        }
      }
      if (targetId) {
        const res = await chatApi.getMessages(targetId);
        if (res?.conversation) setConversation(res.conversation);
        setMessages(Array.isArray(res?.messages) ? res.messages : []);
      }
    } catch (err) {
      Alert.alert("Lỗi", err?.message || "Không thể mở cuộc trò chuyện lúc này.");
    } finally {
      setIsLoading(false);
    }
  }, [initialConvId, paramProvider?.id, paramService?.id]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
    }
  }, [messages.length]);

  useEffect(() => {
    if (!user?.id) return undefined;
    const channel = echo.private(`user.${user.id}`);
    const handleIncoming = (payload) => {
      if (Number(payload?.conversation_id) !== Number(convIdRef.current)) return;
      const incoming = payload?.message;
      if (!incoming) return;
      setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
      if (incoming.sender_role === "provider") {
        // Đánh dấu đã đọc ngay khi đang xem màn hình chat
        chatApi.getMessages(Number(payload.conversation_id)).catch(() => {});
      }
    };
    channel.listen(".chat.message.sent", handleIncoming);
    return () => {
      channel.stopListening(".chat.message.sent", handleIncoming);
    };
  }, [user?.id]);

  const handleSend = async () => {
    const clean = draft.trim();
    if (!clean || !conversationId || isSending) return;
    setIsSending(true);
    const attachSvcId = pendingServiceAttachRef.current;
    pendingServiceAttachRef.current = null;
    setDraft("");

    try {
      const res = await chatApi.sendMessage(conversationId, {
        content: clean,
        serviceId: attachSvcId,
      });
      if (res?.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message],
        );
      }
    } catch (err) {
      setDraft(clean);
      Alert.alert("Không thể gửi", err?.message || "Vui lòng kiểm tra kết nối và thử lại.");
    } finally {
      setIsSending(false);
    }
  };

  const provider = conversation?.provider || paramProvider;
  const serviceContext = conversation?.service || paramService;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <StatusBar style="dark" />

      {/* Header NCC */}
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          hitSlop={10}
          accessibilityLabel="Quay lại"
        >
          <ArrowLeft size={21} color="#0F172A" />
        </Pressable>

        {provider?.avatar_url ? (
          <Image source={{ uri: provider.avatar_url }} style={styles.headerAvatar} />
        ) : (
          <View style={styles.headerAvatarFallback}>
            <Building2 size={18} color={colors.brandPrimary} />
          </View>
        )}

        <View style={styles.headerInfo}>
          <View style={styles.headerNameRow}>
            <AppText style={styles.headerName} numberOfLines={1}>
              {provider?.business_name || "Nhà cung cấp"}
            </AppText>
            {provider?.is_verified !== false ? <BadgeCheck size={15} color="#10B981" /> : null}
          </View>
          <AppText style={styles.headerSub} numberOfLines={1}>
            Đối tác lữ hành{provider?.phone ? ` · ${provider.phone}` : ""}
          </AppText>
        </View>
      </View>

      {/* Thẻ dịch vụ đang trao đổi */}
      {serviceContext ? (
        <Pressable
          onPress={() =>
            navigation.navigate("Detail", { serviceId: serviceContext.id, tour: serviceContext })
          }
          style={({ pressed }) => [styles.serviceBanner, pressed && styles.pressed]}
        >
          <View style={styles.serviceBannerIcon}>
            <Compass size={16} color={colors.brandPrimary} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText style={styles.serviceBannerTitle} numberOfLines={1}>
              {serviceContext.name}
            </AppText>
            {serviceContext.base_price ? (
              <AppText style={styles.serviceBannerPrice}>
                {formatCurrencyVnd(serviceContext.base_price)}
              </AppText>
            ) : null}
          </View>
          <AppText style={styles.serviceBannerLink}>Xem dịch vụ</AppText>
        </Pressable>
      ) : null}

      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
      >
        {isLoading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.brandPrimary} />
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={styles.messagesList}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => {
              const isMine = item.sender_role === "tourist";
              return (
                <View
                  style={[styles.msgGroup, isMine ? styles.msgGroupRight : styles.msgGroupLeft]}
                >
                  {item.service ? (
                    <View style={styles.inlineServicePill}>
                      <Compass size={12} color={colors.brandPrimary} />
                      <AppText style={styles.inlineServiceText} numberOfLines={1}>
                        {item.service.name}
                      </AppText>
                    </View>
                  ) : null}
                  <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleTheirs]}>
                    <AppText style={[styles.bubbleText, isMine && styles.bubbleTextMine]}>
                      {item.content}
                    </AppText>
                  </View>
                  <AppText style={styles.msgTime}>{formatMsgTime(item.created_at)}</AppText>
                </View>
              );
            }}
            ListEmptyComponent={
              <View style={styles.emptyChat}>
                <AppText style={styles.emptyChatTitle}>
                  Bắt đầu trao đổi với {provider?.business_name || "Nhà cung cấp"}
                </AppText>
                <AppText style={styles.emptyChatDesc}>
                  Bạn có thể hỏi về tình trạng phòng trống, chính sách phụ thu, giờ nhận phòng hoặc
                  yêu cầu đặc biệt trước khi đặt chỗ.
                </AppText>
              </View>
            }
          />
        )}

        {/* Thanh nhập tin nhắn */}
        <View style={[styles.composerBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Nhập tin nhắn cho Nhà cung cấp..."
            placeholderTextColor="#94A3B8"
            style={styles.input}
            multiline
            maxLength={2000}
            returnKeyType="send"
            onSubmitEditing={handleSend}
          />
          <Pressable
            onPress={handleSend}
            disabled={!draft.trim() || isSending}
            style={({ pressed }) => [
              styles.sendBtn,
              (!draft.trim() || isSending) && styles.sendBtnDisabled,
              pressed && draft.trim() && styles.pressed,
            ]}
            accessibilityLabel="Gửi tin nhắn"
          >
            {isSending ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Send size={17} color="#FFFFFF" />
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
  flex1: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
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
  headerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  headerAvatarFallback: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#E0F2FE",
    alignItems: "center",
    justifyContent: "center",
  },
  headerInfo: {
    flex: 1,
  },
  headerNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  headerName: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
    flexShrink: 1,
  },
  headerSub: {
    fontSize: 12,
    color: "#64748B",
  },
  pressed: {
    opacity: 0.78,
  },
  serviceBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    backgroundColor: "#F0F9FF",
    borderBottomWidth: 1,
    borderBottomColor: "#BAE6FD",
  },
  serviceBannerIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  serviceBannerTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },
  serviceBannerPrice: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.brandPrimary,
  },
  serviceBannerLink: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.brandPrimary,
  },
  centerBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  messagesList: {
    padding: spacing.md,
    gap: 12,
    paddingBottom: 20,
  },
  msgGroup: {
    maxWidth: "82%",
    gap: 4,
  },
  msgGroupRight: {
    alignSelf: "flex-end",
    alignItems: "flex-end",
  },
  msgGroupLeft: {
    alignSelf: "flex-start",
    alignItems: "flex-start",
  },
  inlineServicePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  inlineServiceText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#334155",
  },
  bubble: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
  },
  bubbleMine: {
    backgroundColor: colors.brandPrimary,
    borderBottomRightRadius: 4,
  },
  bubbleTheirs: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderBottomLeftRadius: 4,
  },
  bubbleText: {
    fontSize: 14.5,
    lineHeight: 20.5,
    color: "#0F172A",
  },
  bubbleTextMine: {
    color: "#FFFFFF",
  },
  msgTime: {
    fontSize: 10.5,
    color: "#94A3B8",
    paddingHorizontal: 4,
  },
  emptyChat: {
    paddingVertical: 56,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
    gap: 8,
  },
  emptyChatTitle: {
    fontSize: 15.5,
    fontWeight: "800",
    color: "#0F172A",
    textAlign: "center",
  },
  emptyChatDesc: {
    fontSize: 13.5,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 20,
  },
  composerBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingTop: 10,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  input: {
    flex: 1,
    maxHeight: 110,
    minHeight: 42,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14.5,
    color: "#0F172A",
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: {
    backgroundColor: "#CBD5E1",
  },
});
