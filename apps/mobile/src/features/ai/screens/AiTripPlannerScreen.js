import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  History,
  MapPin,
  Plus,
  Send,
  Sparkles,
  Star,
  Trash2,
  Wallet,
  X,
} from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import FloatingToast from "../../../components/common/FloatingToast";
import { useAuth } from "../../../hooks/useAuth";
import { echo } from "../../../lib/echo";
import { colors, radius, spacing, touchTarget } from "../../../theme/tokens";
import aiTripPlannerApi from "../services/aiTripPlannerApi";

const STARTER_PROMPTS = [
  "Đi Đà Nẵng 3 ngày 2 đêm cho 2 người, ngân sách 5 triệu",
  "Gợi ý homestay Đà Lạt cuối tuần có mang thú cưng",
  "Lịch trình Hội An 2 ngày kết hợp khách sạn và tour trải nghiệm",
  "Có dịch vụ nào đang khuyến mãi tốt trên hệ thống không?",
];

const SERVICE_TYPE_LABELS = {
  hotel: "Khách sạn",
  homestay: "Homestay",
  tour: "Tour",
  vehicle: "Phương tiện",
};

function formatVnd(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num) || num <= 0) return "Liên hệ";
  return `${Math.round(num).toLocaleString("vi-VN")} đ`;
}

export default function AiTripPlannerScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated } = useAuth();
  const scrollRef = useRef(null);
  const activeRequestIdRef = useRef(null);

  const [sessionId, setSessionId] = useState(null);
  const [sessionTitle, setSessionTitle] = useState("Trợ lý AI");
  const [tripState, setTripState] = useState({});
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [liveSteps, setLiveSteps] = useState([]);

  const [historyVisible, setHistoryVisible] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);
  const [toast, setToast] = useState(null);

  // Lắng nghe tiến trình làm việc realtime của AI qua Laravel Reverb (private-user.{id})
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return undefined;

    const channel = echo.private(`user.${user.id}`);
    const handleAiProgress = (payload) => {
      if (payload?.feature !== "trip_planner") return;
      if (activeRequestIdRef.current && payload?.request_id !== activeRequestIdRef.current) {
        return;
      }

      setLiveSteps((prev) => {
        const nextEntry = {
          step: payload.step || prev.length + 1,
          stage: payload.stage || "searching",
          label: payload.label || "Đang xử lý...",
          detail: payload.detail || null,
        };
        if (prev.length > 0 && prev[prev.length - 1].label === nextEntry.label) {
          return prev;
        }
        return [...prev.slice(-5), nextEntry];
      });
      scrollToEndSoon();
    };

    channel.listen(".ai.progress.updated", handleAiProgress);

    return () => {
      channel.stopListening(".ai.progress.updated", handleAiProgress);
    };
  }, [isAuthenticated, user?.id]);

  const loadSessions = useCallback(async () => {
    if (!isAuthenticated) return;
    setIsLoadingSessions(true);
    try {
      const res = await aiTripPlannerApi.listSessions();
      setSessions(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setSessions([]);
    } finally {
      setIsLoadingSessions(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (historyVisible) {
      loadSessions();
    }
  }, [historyVisible, loadSessions]);

  const scrollToEndSoon = () => {
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 120);
  };

  const handleNewTrip = () => {
    setSessionId(null);
    setSessionTitle("Trợ lý Lịch trình AI");
    setTripState({});
    setMessages([]);
    setHistoryVisible(false);
  };

  const handleOpenSession = async (targetId) => {
    setHistoryVisible(false);
    setIsSending(true);
    try {
      const res = await aiTripPlannerApi.getSession(targetId);
      const data = res?.data;
      if (data?.session) {
        setSessionId(data.session.id);
        setSessionTitle(data.session.title || "Kế hoạch du lịch");
        setTripState(data.session.trip_state || {});
      }
      setMessages(Array.isArray(data?.messages) ? data.messages : []);
      scrollToEndSoon();
    } catch (err) {
      setToast({
        tone: "error",
        message: err?.message || "Không thể tải lại phiên lập kế hoạch.",
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleDeleteSession = async (targetId) => {
    try {
      await aiTripPlannerApi.deleteSession(targetId);
      setSessions((prev) => prev.filter((item) => item.id !== targetId));
      if (sessionId === targetId) {
        handleNewTrip();
      }
    } catch (err) {
      setToast({
        tone: "error",
        message: err?.message || "Không thể xóa phiên này.",
      });
    }
  };

  const handleSend = async (overrideText = null) => {
    const text = String(overrideText ?? inputText).trim();
    if (!text || isSending) return;

    if (!isAuthenticated) {
      navigation.navigate("Auth");
      return;
    }

    const requestId = `tp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    activeRequestIdRef.current = requestId;

    const optimisticUserMsg = {
      id: `local-${Date.now()}`,
      role: "user",
      content: text,
    };

    setMessages((prev) => [...prev, optimisticUserMsg]);
    setInputText("");
    setLiveSteps([
      {
        step: 0,
        stage: "analyzing",
        label: "Đang gửi yêu cầu tới trợ lý AI...",
        detail: null,
      },
    ]);
    setIsSending(true);
    scrollToEndSoon();

    try {
      const res = await aiTripPlannerApi.chat({
        message: text,
        sessionId,
        requestId,
      });
      const data = res?.data;
      if (data?.session) {
        setSessionId(data.session.id);
        setSessionTitle(data.session.title || "Kế hoạch du lịch");
        setTripState(data.session.trip_state || {});
      }
      if (data?.message) {
        setMessages((prev) => [...prev, data.message]);
      }
      scrollToEndSoon();
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id));
      setInputText(text);
      setToast({
        tone: "error",
        message: err?.message || "Trợ lý AI tạm thời bận. Vui lòng thử lại sau.",
      });
    } finally {
      activeRequestIdRef.current = null;
      setLiveSteps([]);
      setIsSending(false);
    }
  };

  const handleOpenService = (svc) => {
    navigation.navigate("Detail", {
      serviceId: svc.id,
      tour: {
        ...svc,
        price: svc.final_price ?? svc.base_price,
        cover_image: svc.cover_url,
      },
    });
  };

  const stateChips = [
    tripState?.destination ? { icon: MapPin, label: tripState.destination } : null,
    tripState?.days ? { icon: CalendarDays, label: `${tripState.days} ngày` } : null,
    tripState?.budget_vnd ? { icon: Wallet, label: formatVnd(tripState.budget_vnd) } : null,
    tripState?.allow_pets ? { icon: Sparkles, label: "Có thú cưng" } : null,
  ].filter(Boolean);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={styles.iconBtn}
          accessibilityLabel="Quay lại"
        >
          <ArrowLeft size={20} color={colors.inkPrimary} />
        </Pressable>

        <View style={styles.headerCenter}>
          <AppText style={styles.headerTitle} numberOfLines={1}>
            {sessionTitle}
          </AppText>
          <AppText style={styles.headerSub}>Gợi ý dịch vụ và tạo lịch trình</AppText>
        </View>

        <View style={styles.headerActions}>
          {isAuthenticated ? (
            <>
              <Pressable
                onPress={() => setHistoryVisible(true)}
                style={styles.iconBtn}
                accessibilityLabel="Lịch sử chuyến đi"
              >
                <History size={19} color={colors.inkPrimary} />
              </Pressable>
              <Pressable
                onPress={handleNewTrip}
                style={styles.iconBtn}
                accessibilityLabel="Tạo chuyến đi mới"
              >
                <Plus size={20} color={colors.brandPrimary} />
              </Pressable>
            </>
          ) : (
            <View style={{ width: 40 }} />
          )}
        </View>
      </View>

      {/* Active Working Memory Strip */}
      {stateChips.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.stateStrip}
          contentContainerStyle={styles.stateStripContent}
        >
          {stateChips.map((chip, idx) => {
            const IconComp = chip.icon;
            return (
              <View key={`chip-${idx}`} style={styles.stateChip}>
                <IconComp size={13} color={colors.brandPrimary} />
                <AppText style={styles.stateChipText}>{chip.label}</AppText>
              </View>
            );
          })}
        </ScrollView>
      )}

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
      >
        {!isAuthenticated ? (
          <View style={styles.guestWrap}>
            <View style={styles.guestCard}>
              <View style={styles.guestIcon}>
                <Sparkles size={24} color={colors.brandPrimary} />
              </View>
              <AppText style={styles.guestTitle}>Đăng nhập để lập kế hoạch du lịch AI</AppText>
              <AppText style={styles.guestDesc}>
                Trợ lý AI sẽ tra cứu phòng, tour, phương tiện thật đang còn chỗ và lưu lại toàn bộ
                lịch trình theo tài khoản của bạn.
              </AppText>
              <Pressable
                onPress={() => navigation.navigate("Auth")}
                style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.9 }]}
              >
                <AppText style={styles.primaryBtnText}>Đăng nhập / Đăng ký</AppText>
                <ArrowRight size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        ) : (
          <>
            <ScrollView
              ref={scrollRef}
              style={styles.chatScroll}
              contentContainerStyle={styles.chatContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {messages.length === 0 ? (
                <View style={styles.emptyState}>
                  <View style={styles.emptyIconBox}>
                    <Sparkles size={24} color={colors.brandPrimary} />
                  </View>
                  <AppText style={styles.emptyTitle}>Bạn muốn đi đâu sắp tới?</AppText>
                  <AppText style={styles.emptySubtitle}>
                    Nhập điểm đến, số ngày, ngân sách hoặc nhu cầu đặc biệt — trợ lý sẽ tự tìm dịch
                    vụ thật đang mở bán và lên lịch trình chi tiết.
                  </AppText>

                  <View style={styles.promptGrid}>
                    {STARTER_PROMPTS.map((prompt) => (
                      <Pressable
                        key={prompt}
                        onPress={() => handleSend(prompt)}
                        style={({ pressed }) => [styles.promptCard, pressed && { opacity: 0.85 }]}
                      >
                        <AppText style={styles.promptText}>{prompt}</AppText>
                        <ArrowRight size={15} color={colors.brandPrimary} />
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : (
                messages.map((msg) =>
                  msg.role === "user" ? (
                    <View key={msg.id} style={styles.userRow}>
                      <View style={styles.userBubble}>
                        <AppText style={styles.userText}>{msg.content}</AppText>
                      </View>
                    </View>
                  ) : (
                    <View key={msg.id} style={styles.assistantCard}>
                      <AppText style={styles.assistantText}>{msg.content}</AppText>

                      {/* Itinerary Days */}
                      {Array.isArray(msg.itinerary) && msg.itinerary.length > 0 && (
                        <View style={styles.sectionBlock}>
                          <AppText style={styles.blockHeading}>Lịch trình gợi ý</AppText>
                          {msg.itinerary.map((day, dIdx) => (
                            <View key={`day-${day.day}-${dIdx}`} style={styles.dayBox}>
                              <View style={styles.dayHeader}>
                                <View style={styles.dayBadge}>
                                  <AppText style={styles.dayBadgeText}>Ngày {day.day}</AppText>
                                </View>
                                <AppText style={styles.dayTitle} numberOfLines={2}>
                                  {day.title}
                                </AppText>
                              </View>

                              {Array.isArray(day.items) &&
                                day.items.map((item, iIdx) => (
                                  <View key={`item-${iIdx}`} style={styles.timelineRow}>
                                    <View style={styles.timePill}>
                                      <Clock size={11} color={colors.brandPrimary} />
                                      <AppText style={styles.timeText}>{item.time}</AppText>
                                    </View>
                                    <View style={styles.timelineBody}>
                                      <AppText style={styles.itemTitle}>{item.title}</AppText>
                                      {item.detail ? (
                                        <AppText style={styles.itemDetail}>{item.detail}</AppText>
                                      ) : null}
                                    </View>
                                  </View>
                                ))}
                            </View>
                          ))}
                        </View>
                      )}

                      {/* Budget Breakdown */}
                      {Array.isArray(msg.budget_breakdown) && msg.budget_breakdown.length > 0 && (
                        <View style={styles.budgetBox}>
                          <AppText style={styles.blockHeading}>Dự trù chi phí</AppText>
                          {msg.budget_breakdown.map((row, bIdx) => (
                            <View key={`b-${bIdx}`} style={styles.budgetRow}>
                              <AppText style={styles.budgetLabel}>{row.label}</AppText>
                              <AppText style={styles.budgetAmount}>
                                {formatVnd(row.amount_vnd)}
                              </AppText>
                            </View>
                          ))}
                          <View style={styles.budgetTotalRow}>
                            <AppText style={styles.budgetTotalLabel}>Ước tính tổng</AppText>
                            <AppText style={styles.budgetTotalValue}>
                              {formatVnd(
                                msg.budget_breakdown.reduce(
                                  (sum, r) => sum + Number(r.amount_vnd || 0),
                                  0,
                                ),
                              )}
                            </AppText>
                          </View>
                        </View>
                      )}

                      {/* Hydrated Real Services Carousel */}
                      {Array.isArray(msg.recommended_services) &&
                        msg.recommended_services.length > 0 && (
                          <View style={styles.sectionBlock}>
                            <AppText style={styles.blockHeading}>
                              Dịch vụ thật phù hợp ({msg.recommended_services.length})
                            </AppText>
                            <ScrollView
                              horizontal
                              showsHorizontalScrollIndicator={false}
                              contentContainerStyle={styles.serviceCarousel}
                            >
                              {msg.recommended_services.map((svc) => (
                                <Pressable
                                  key={svc.id}
                                  onPress={() => handleOpenService(svc)}
                                  style={({ pressed }) => [
                                    styles.serviceCard,
                                    pressed && { opacity: 0.92 },
                                  ]}
                                >
                                  {svc.cover_url ? (
                                    <Image
                                      source={{ uri: svc.cover_url }}
                                      style={styles.serviceImage}
                                      resizeMode="cover"
                                    />
                                  ) : (
                                    <View style={styles.serviceImagePlaceholder}>
                                      <MapPin size={22} color={colors.inkSubtle} />
                                    </View>
                                  )}

                                  <View style={styles.serviceCardBody}>
                                    <View style={styles.serviceMetaRow}>
                                      <View style={styles.typePill}>
                                        <AppText style={styles.typePillText}>
                                          {SERVICE_TYPE_LABELS[svc.type] || svc.type}
                                        </AppText>
                                      </View>
                                      {Number(svc.rating_avg) > 0 ? (
                                        <View style={styles.ratingRow}>
                                          <Star size={12} color="#D97706" fill="#D97706" />
                                          <AppText style={styles.ratingText}>
                                            {svc.rating_avg}
                                          </AppText>
                                        </View>
                                      ) : null}
                                    </View>

                                    <AppText style={styles.serviceName} numberOfLines={2}>
                                      {svc.name}
                                    </AppText>
                                    {svc.location_name ? (
                                      <AppText style={styles.serviceLoc} numberOfLines={1}>
                                        {svc.location_name}
                                      </AppText>
                                    ) : null}

                                    <View style={styles.priceFooter}>
                                      <View>
                                        {svc.discount_percent > 0 ? (
                                          <AppText style={styles.oldPrice}>
                                            {formatVnd(svc.base_price)}
                                          </AppText>
                                        ) : null}
                                        <AppText style={styles.finalPrice}>
                                          {formatVnd(svc.final_price ?? svc.base_price)}
                                        </AppText>
                                      </View>

                                      <View style={styles.bookNowPill}>
                                        <AppText style={styles.bookNowText}>Xem & Đặt</AppText>
                                      </View>
                                    </View>
                                  </View>
                                </Pressable>
                              ))}
                            </ScrollView>
                          </View>
                        )}
                    </View>
                  ),
                )
              )}

              {isSending && (
                <View style={styles.progressCard}>
                  <View style={styles.progressHeader}>
                    <Sparkles size={15} color={colors.brandPrimary} />
                    <AppText style={styles.progressHeading}>Tiến trình tra cứu trực tiếp</AppText>
                  </View>

                  {(liveSteps.length > 0
                    ? liveSteps
                    : [
                        {
                          step: 1,
                          stage: "analyzing",
                          label: "Đang tra cứu dịch vụ thật và xây dựng lịch trình...",
                          detail: null,
                        },
                      ]
                  ).map((entry, idx, arr) => {
                    const isCurrent = idx === arr.length - 1;
                    return (
                      <View key={`live-${entry.step}-${idx}`} style={styles.progressRow}>
                        {isCurrent ? (
                          <ActivityIndicator
                            size="small"
                            color={colors.brandPrimary}
                            style={styles.progressIcon}
                          />
                        ) : (
                          <CheckCircle2 size={16} color="#059669" style={styles.progressIcon} />
                        )}
                        <View style={styles.progressTextCol}>
                          <AppText
                            style={[styles.progressLabel, !isCurrent && styles.progressLabelDone]}
                          >
                            {entry.label}
                          </AppText>
                          {entry.detail ? (
                            <AppText style={styles.progressDetail}>{entry.detail}</AppText>
                          ) : null}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </ScrollView>

            {/* Input Composer */}
            <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
              <TextInput
                value={inputText}
                onChangeText={setInputText}
                placeholder="VD: Đổi khách sạn gần biển hơn, giữ nguyên tour..."
                placeholderTextColor={colors.inkSubtle}
                multiline
                maxLength={1000}
                style={styles.textInput}
                editable={!isSending}
              />
              <Pressable
                onPress={() => handleSend()}
                disabled={!inputText.trim() || isSending}
                style={({ pressed }) => [
                  styles.sendBtn,
                  (!inputText.trim() || isSending) && styles.sendBtnDisabled,
                  pressed && { opacity: 0.85 },
                ]}
                accessibilityLabel="Gửi yêu cầu"
              >
                <Send size={18} color="#FFFFFF" />
              </Pressable>
            </View>
          </>
        )}
      </KeyboardAvoidingView>

      {/* Session History Modal */}
      <Modal
        visible={historyVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setHistoryVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.historySheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.sheetHeader}>
              <AppText style={styles.sheetTitle}>Lịch sử kế hoạch AI</AppText>
              <Pressable onPress={() => setHistoryVisible(false)} style={styles.iconBtn}>
                <X size={20} color={colors.inkPrimary} />
              </Pressable>
            </View>

            {isLoadingSessions ? (
              <View style={styles.sheetCenter}>
                <ActivityIndicator color={colors.brandPrimary} />
              </View>
            ) : sessions.length === 0 ? (
              <View style={styles.sheetCenter}>
                <AppText style={styles.emptyHistoryText}>Chưa có phiên lập kế hoạch nào.</AppText>
              </View>
            ) : (
              <ScrollView style={{ maxHeight: 380 }}>
                {sessions.map((item) => (
                  <View key={item.id} style={styles.sessionRow}>
                    <Pressable
                      onPress={() => handleOpenSession(item.id)}
                      style={styles.sessionInfo}
                    >
                      <AppText style={styles.sessionName} numberOfLines={1}>
                        {item.title}
                      </AppText>
                      <AppText style={styles.sessionMeta} numberOfLines={1}>
                        {[
                          item.trip_state?.destination,
                          item.trip_state?.days ? `${item.trip_state.days} ngày` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Đã lưu"}
                      </AppText>
                    </Pressable>
                    <Pressable
                      onPress={() => handleDeleteSession(item.id)}
                      style={styles.deleteBtn}
                      accessibilityLabel="Xóa phiên"
                    >
                      <Trash2 size={16} color={colors.statusDanger || "#DC2626"} />
                    </Pressable>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <FloatingToast
        visible={Boolean(toast)}
        tone={toast?.tone || "info"}
        message={toast?.message || ""}
        onHide={() => setToast(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surfaceBase,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    backgroundColor: colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCenter: {
    flex: 1,
    paddingHorizontal: 6,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.inkPrimary,
  },
  headerSub: {
    fontSize: 12,
    color: colors.inkSubtle,
    marginTop: 1,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
  },
  stateStrip: {
    maxHeight: 44,
    backgroundColor: colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  stateStripContent: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    gap: 8,
    alignItems: "center",
  },
  stateChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: "#F0F9FF",
    borderWidth: 1,
    borderColor: "#BAE6FD",
  },
  stateChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.brandPrimary,
  },
  guestWrap: {
    flex: 1,
    justifyContent: "center",
    padding: spacing.lg,
  },
  guestCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 20,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: "center",
    gap: 10,
  },
  guestIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#E0F2FE",
    alignItems: "center",
    justifyContent: "center",
  },
  guestTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.inkPrimary,
    textAlign: "center",
  },
  guestDesc: {
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.inkSubtle,
    textAlign: "center",
  },
  primaryBtn: {
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: 20,
    minHeight: 46,
    borderRadius: radius.lg,
    width: "100%",
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 14.5,
    fontWeight: "700",
  },
  chatScroll: {
    flex: 1,
  },
  chatContent: {
    padding: spacing.md,
    gap: 14,
    paddingBottom: 24,
  },
  emptyState: {
    paddingTop: 20,
    alignItems: "center",
    gap: 10,
  },
  emptyIconBox: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: "#E0F2FE",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.inkPrimary,
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.inkSubtle,
    textAlign: "center",
    paddingHorizontal: spacing.sm,
  },
  promptGrid: {
    width: "100%",
    gap: 10,
    marginTop: 10,
  },
  promptCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  promptText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.inkPrimary,
    fontWeight: "500",
  },
  userRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  userBubble: {
    maxWidth: "84%",
    backgroundColor: colors.brandPrimary,
    borderRadius: 16,
    borderBottomRightRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  userText: {
    color: "#FFFFFF",
    fontSize: 14,
    lineHeight: 20,
  },
  assistantCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: 14,
    gap: 14,
  },
  assistantText: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.inkPrimary,
  },
  sectionBlock: {
    gap: 10,
  },
  blockHeading: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.inkPrimary,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  dayBox: {
    backgroundColor: colors.surfaceBase,
    borderRadius: 12,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  dayHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  dayBadge: {
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  dayBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  dayTitle: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.inkPrimary,
  },
  timelineRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingTop: 2,
  },
  timePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#E0F2FE",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    marginTop: 1,
  },
  timeText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.brandPrimary,
  },
  timelineBody: {
    flex: 1,
    gap: 2,
  },
  itemTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.inkPrimary,
  },
  itemDetail: {
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.inkSubtle,
  },
  budgetBox: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: 6,
  },
  budgetRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  budgetLabel: {
    fontSize: 13,
    color: colors.inkBody,
    flex: 1,
  },
  budgetAmount: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.inkPrimary,
  },
  budgetTotalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingTop: 8,
    marginTop: 4,
  },
  budgetTotalLabel: {
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.inkPrimary,
  },
  budgetTotalValue: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.brandPrimary,
  },
  serviceCarousel: {
    gap: 10,
    paddingRight: 4,
  },
  serviceCard: {
    width: 224,
    backgroundColor: colors.surfaceBase,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    overflow: "hidden",
  },
  serviceImage: {
    width: "100%",
    height: 118,
    backgroundColor: "#E2E8F0",
  },
  serviceImagePlaceholder: {
    width: "100%",
    height: 118,
    backgroundColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  serviceCardBody: {
    padding: 10,
    gap: 5,
  },
  serviceMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  typePill: {
    backgroundColor: "#E0F2FE",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  typePillText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: colors.brandPrimary,
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  ratingText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: colors.inkPrimary,
  },
  serviceName: {
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.inkPrimary,
    lineHeight: 18,
  },
  serviceLoc: {
    fontSize: 12,
    color: colors.inkSubtle,
  },
  priceFooter: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginTop: 4,
  },
  oldPrice: {
    fontSize: 11,
    color: colors.inkSubtle,
    textDecorationLine: "line-through",
  },
  finalPrice: {
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.brandPrimary,
  },
  bookNowPill: {
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  bookNowText: {
    color: "#FFFFFF",
    fontSize: 11.5,
    fontWeight: "700",
  },
  progressCard: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  progressHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  progressHeading: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.inkPrimary,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
  },
  progressIcon: {
    marginTop: 2,
    width: 18,
  },
  progressTextCol: {
    flex: 1,
    gap: 2,
  },
  progressLabel: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: "600",
    color: colors.inkPrimary,
  },
  progressLabelDone: {
    fontWeight: "500",
    color: colors.inkSubtle,
  },
  progressDetail: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.brandPrimary,
  },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    paddingHorizontal: spacing.md,
    paddingTop: 10,
    backgroundColor: colors.surfaceElevated,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  textInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 110,
    backgroundColor: colors.surfaceBase,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.inkPrimary,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: {
    opacity: 0.45,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "flex-end",
  },
  historySheet: {
    backgroundColor: colors.surfaceElevated,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: spacing.md,
    gap: 10,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sheetTitle: {
    fontSize: 16.5,
    fontWeight: "700",
    color: colors.inkPrimary,
  },
  sheetCenter: {
    paddingVertical: 32,
    alignItems: "center",
  },
  emptyHistoryText: {
    fontSize: 13.5,
    color: colors.inkSubtle,
  },
  sessionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    gap: 10,
  },
  sessionInfo: {
    flex: 1,
    gap: 2,
  },
  sessionName: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.inkPrimary,
  },
  sessionMeta: {
    fontSize: 12,
    color: colors.inkSubtle,
  },
  deleteBtn: {
    width: touchTarget.minHeight,
    height: touchTarget.minHeight,
    alignItems: "center",
    justifyContent: "center",
  },
});
