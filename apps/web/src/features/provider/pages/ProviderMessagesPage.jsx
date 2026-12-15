import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MessageCircle, Search, Send, Compass, Phone, Mail } from "lucide-react";
import ProviderLayout from "../layouts/ProviderLayout";
import Typography from "../../../components/ui/Typography";
import { Skeleton } from "../../../components/ui/Skeleton";
import { useAuth } from "../../../hooks/useAuth";
import { echo } from "../../../lib/echo";
import { queryKeys } from "../../../lib/queryClient";
import providerChatApi from "../services/providerChatApi";
import { formatCurrencyVnd } from "../models/serviceFormModel";

function formatShortTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();
  if (sameDay) {
    return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
}

export default function ProviderMessagesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const providerId = user?.provider_profile?.id;

  const [searchText, setSearchText] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState([]);
  const [activeConvDetail, setActiveConvDetail] = useState(null);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const messagesEndRef = useRef(null);
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  const { data: convResponse, isLoading: loadingList } = useQuery({
    queryKey: queryKeys.providerConversations(searchText),
    queryFn: () => providerChatApi.listConversations(searchText),
    staleTime: 15 * 1000,
  });

  const conversations = useMemo(() => convResponse?.data || [], [convResponse]);

  // Tự chọn cuộc trò chuyện đầu tiên nếu chưa chọn
  useEffect(() => {
    if (!selectedId && conversations.length > 0) {
      setSelectedId(conversations[0].id);
    }
  }, [conversations, selectedId]);

  // Tải lịch sử tin nhắn khi đổi cuộc trò chuyện
  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      setActiveConvDetail(null);
      return;
    }
    let cancelled = false;
    setLoadingMessages(true);
    providerChatApi
      .getMessages(selectedId)
      .then((res) => {
        if (cancelled) return;
        setMessages(res?.data?.messages || []);
        setActiveConvDetail(res?.data?.conversation || null);
        queryClient.invalidateQueries({ queryKey: queryKeys.providerBadges() });
        queryClient.invalidateQueries({ queryKey: ["provider", "conversations"] });
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingMessages(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedId, queryClient]);

  // Cuộn xuống tin nhắn mới nhất
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedId]);

  // Lắng nghe tin nhắn Realtime từ Du khách qua Reverb
  useEffect(() => {
    if (!providerId) return undefined;
    const channel = echo.private(`provider.${providerId}`);

    const handleIncoming = (payload) => {
      const convId = Number(payload?.conversation_id);
      const incomingMsg = payload?.message;
      queryClient.invalidateQueries({ queryKey: ["provider", "conversations"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.providerBadges() });

      if (convId && convId === Number(selectedIdRef.current) && incomingMsg) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === incomingMsg.id)) return prev;
          return [...prev, incomingMsg];
        });
        if (incomingMsg.sender_role === "tourist") {
          // Đánh dấu đã đọc ngay khi Provider đang mở đúng cuộc trò chuyện đó
          providerChatApi.getMessages(convId).then(() => {
            queryClient.invalidateQueries({ queryKey: queryKeys.providerBadges() });
            queryClient.invalidateQueries({ queryKey: ["provider", "conversations"] });
          });
        }
      }
    };

    channel.listen(".chat.message.sent", handleIncoming);
    return () => {
      channel.stopListening(".chat.message.sent", handleIncoming);
    };
  }, [providerId, queryClient]);

  const sendMutation = useMutation({
    mutationFn: ({ conversationId, content }) =>
      providerChatApi.sendMessage(conversationId, content),
    onSuccess: (res) => {
      const newMsg = res?.data?.message;
      if (newMsg) {
        setMessages((prev) => (prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]));
      }
      setDraft("");
      queryClient.invalidateQueries({ queryKey: ["provider", "conversations"] });
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !selectedId || sendMutation.isPending) return;
    sendMutation.mutate({ conversationId: selectedId, content: trimmed });
  };

  const selectedSummary =
    activeConvDetail || conversations.find((c) => c.id === selectedId) || null;

  return (
    <ProviderLayout activeTab="messages">
      <div className="space-y-5">
        <div>
          <Typography variant="h1" className="text-2xl sm:text-3xl font-bold text-ink-primary">
            Tin nhắn khách hàng
          </Typography>
          <Typography variant="body-sm" className="text-ink-subtle mt-1">
            Trao đổi trực tiếp và tư vấn dịch vụ tức thời với du khách đang quan tâm cơ sở của bạn.
          </Typography>
        </div>

        <div className="bg-surface-elevated border border-border-subtle rounded-2xl shadow-xs overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[600px] max-h-[calc(100vh-190px)]">
          {/* Cột trái: Danh sách cuộc trò chuyện */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-border-subtle flex flex-col min-h-0">
            <div className="p-3.5 border-b border-border-subtle bg-slate-50/70">
              <div className="relative">
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Tìm tên khách hàng, nội dung..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-border-subtle bg-surface-elevated text-sm text-ink-primary outline-hidden focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
                />
                <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-border-subtle">
              {loadingList ? (
                <div className="p-4 space-y-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-3">
                      <Skeleton className="w-11 h-11 rounded-full shrink-0" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-32" />
                        <Skeleton className="h-3 w-44" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : conversations.length === 0 ? (
                <div className="p-10 text-center text-ink-subtle space-y-2">
                  <MessageCircle className="w-10 h-10 mx-auto text-slate-300" />
                  <p className="text-sm font-semibold text-ink-primary">Chưa có tin nhắn nào</p>
                  <p className="text-xs">
                    Khi du khách nhắn tin từ trang chi tiết dịch vụ, cuộc trò chuyện sẽ xuất hiện
                    tại đây ngay lập tức.
                  </p>
                </div>
              ) : (
                conversations.map((conv) => {
                  const isActive = conv.id === selectedId;
                  const unread = Number(conv.unread_count || 0);
                  const touristName = conv.tourist?.name || "Du khách";
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => setSelectedId(conv.id)}
                      className={`w-full p-3.5 text-left flex items-start gap-3 transition-colors cursor-pointer ${
                        isActive ? "bg-brand-light/55" : "hover:bg-slate-50"
                      }`}
                    >
                      {conv.tourist?.avatar_url ? (
                        <img
                          src={conv.tourist.avatar_url}
                          alt={touristName}
                          className="w-11 h-11 rounded-full object-cover border border-border-subtle shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-brand-primary/15 text-brand-primary font-bold flex items-center justify-center shrink-0">
                          {touristName.charAt(0).toUpperCase()}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-sm truncate ${
                              unread > 0
                                ? "font-bold text-ink-primary"
                                : "font-semibold text-ink-primary"
                            }`}
                          >
                            {touristName}
                          </span>
                          <span className="text-[11px] text-ink-subtle shrink-0">
                            {formatShortTime(conv.last_message_at || conv.updated_at)}
                          </span>
                        </div>

                        {conv.service?.name && (
                          <div className="text-[11px] text-brand-primary font-medium truncate mt-0.5">
                            {conv.service.name}
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 mt-1">
                          <span
                            className={`text-xs truncate ${
                              unread > 0 ? "font-semibold text-ink-primary" : "text-ink-subtle"
                            }`}
                          >
                            {conv.last_message_preview || "Bắt đầu cuộc trò chuyện"}
                          </span>
                          {unread > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-brand-primary text-white text-[10px] font-bold shrink-0">
                              {unread > 99 ? "99+" : unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Cột phải: Khung hội thoại chi tiết */}
          <div className="lg:col-span-8 flex flex-col min-h-[420px] bg-slate-50/40">
            {!selectedSummary ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-ink-subtle">
                <MessageCircle className="w-12 h-12 text-slate-300 mb-3" />
                <p className="text-sm font-semibold text-ink-primary">
                  Chọn một cuộc trò chuyện để bắt đầu tư vấn
                </p>
                <p className="text-xs mt-1 max-w-sm">
                  Tin nhắn từ du khách sẽ tự động đồng bộ theo thời gian thực không cần tải lại
                  trang.
                </p>
              </div>
            ) : (
              <>
                {/* Header người đang nhắn */}
                <div className="px-5 py-3.5 bg-surface-elevated border-b border-border-subtle flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {selectedSummary.tourist?.avatar_url ? (
                      <img
                        src={selectedSummary.tourist.avatar_url}
                        alt={selectedSummary.tourist.name}
                        className="w-10 h-10 rounded-full object-cover border border-border-subtle shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-brand-primary/15 text-brand-primary font-bold flex items-center justify-center shrink-0">
                        {(selectedSummary.tourist?.name || "D").charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-ink-primary truncate">
                        {selectedSummary.tourist?.name || "Du khách"}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-ink-subtle mt-0.5">
                        {selectedSummary.tourist?.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="w-3 h-3" />
                            {selectedSummary.tourist.email}
                          </span>
                        )}
                        {selectedSummary.tourist?.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3" />
                            {selectedSummary.tourist.phone}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {selectedSummary.service && (
                    <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-brand-light/50 border border-brand-primary/20 max-w-xs">
                      <Compass className="w-4 h-4 text-brand-primary shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-ink-primary truncate">
                          {selectedSummary.service.name}
                        </p>
                        <p className="text-[11px] text-brand-hover font-semibold">
                          {formatCurrencyVnd(selectedSummary.service.base_price)}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Danh sách tin nhắn */}
                <div className="flex-1 overflow-y-auto p-5 space-y-3">
                  {loadingMessages ? (
                    <div className="flex items-center justify-center py-12">
                      <Loader2 className="w-6 h-6 text-brand-primary animate-spin" />
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="text-center py-12 text-xs text-ink-subtle">
                      Hãy gửi lời chào đầu tiên tới {selectedSummary.tourist?.name || "du khách"}!
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isMine = msg.sender_role === "provider";
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                        >
                          {msg.service && (
                            <div className="mb-1 px-3 py-1.5 rounded-xl bg-surface-elevated border border-border-subtle text-xs text-ink-body flex items-center gap-2 max-w-md shadow-2xs">
                              <Compass className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                              <span className="truncate font-semibold">{msg.service.name}</span>
                              <span className="text-brand-primary font-bold shrink-0">
                                {formatCurrencyVnd(msg.service.base_price)}
                              </span>
                            </div>
                          )}
                          <div
                            className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap shadow-2xs ${
                              isMine
                                ? "bg-brand-primary text-white rounded-br-sm"
                                : "bg-surface-elevated border border-border-subtle text-ink-primary rounded-bl-sm"
                            }`}
                          >
                            {msg.content}
                          </div>
                          <span className="text-[10.5px] text-ink-subtle mt-1 px-1">
                            {formatShortTime(msg.created_at)}
                          </span>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Thanh nhập tin nhắn */}
                <form
                  onSubmit={handleSubmit}
                  className="p-3.5 bg-surface-elevated border-t border-border-subtle flex items-center gap-2.5"
                >
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Nhập tin nhắn trả lời khách hàng..."
                    className="flex-1 px-4 py-2.5 rounded-xl border border-border-subtle bg-surface-base text-sm text-ink-primary outline-hidden focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim() || sendMutation.isPending}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-primary hover:bg-brand-hover text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {sendMutation.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>Gửi</span>
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </ProviderLayout>
  );
}
