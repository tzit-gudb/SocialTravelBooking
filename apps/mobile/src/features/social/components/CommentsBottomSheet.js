import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, TextInput, View } from "react-native";
import { Flag, ShieldAlert, Send, X } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { echo } from "../../../lib/echo";
import { spacing } from "../../../theme/tokens";
import { formatRelativeTime } from "../../explore/models/exploreModel";
import socialService from "../services/socialService";
import SnappyBottomSheet from "./SnappyBottomSheet";
import SocialAvatar from "./SocialAvatar";
import { SocialCommentsSkeleton } from "./SocialSkeletons";

/**
 * BottomSheet hiển thị và gửi bình luận bài viết:
 * - Loading bằng SocialCommentsSkeleton (không dùng vòng xoay trống)
 * - Khi gửi bình luận: hiển thị ngay trạng thái "Đang đăng..." trong khi AI kiểm duyệt ngầm;
 *   + Nếu hợp lệ -> chuyển sang hiển thị chính thức liền mạch
 *   + Nếu vi phạm tiêu chuẩn cộng đồng -> ẩn bình luận và hiện thông báo lịch sự
 */
export default function CommentsBottomSheet({
  visible,
  post,
  myProfile,
  onClose,
  onCommentAdded,
  onPressAuthor,
  onReportComment,
}) {
  const [comments, setComments] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [text, setText] = useState("");
  const [moderationNotice, setModerationNotice] = useState("");
  const listRef = useRef(null);

  const loadComments = useCallback(async () => {
    if (!post?.id) return;
    setIsLoading(true);
    try {
      const res = await socialService.getComments(post.id);
      setComments(res.items);
    } catch {
      setComments([]);
    } finally {
      setIsLoading(false);
    }
  }, [post?.id]);

  useEffect(() => {
    if (visible && post?.id) {
      setModerationNotice("");
      loadComments();
    } else {
      setText("");
      setModerationNotice("");
    }
  }, [visible, post?.id, loadComments]);

  // Lắng nghe bình luận realtime khi đang mở chi tiết bài viết
  useEffect(() => {
    if (!visible || !post?.id) return undefined;

    const channelName = `post.${post.id}`;
    const channel = echo.channel(channelName);

    const handleInteraction = (payload) => {
      if (payload?.action === "comment" && payload?.comment?.id) {
        setComments((prev) => {
          if (prev.some((c) => c.id === payload.comment.id)) return prev;
          return [...prev, payload.comment];
        });
        if (typeof payload.comments_count === "number") {
          onCommentAdded?.(post.id, payload.comments_count);
        }
      }
    };

    channel.listen(".post.interaction.updated", handleInteraction);

    return () => {
      echo.leaveChannel(channelName);
    };
  }, [visible, post?.id, onCommentAdded]);

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed || !post?.id) return;

    const tempId = `pending-comment-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimisticComment = {
      id: tempId,
      content: trimmed,
      created_at: new Date().toISOString(),
      _optimisticStatus: "posting",
      author: {
        display_name: myProfile?.display_name || "Bạn",
        username: myProfile?.username || "traveler",
        avatar_url: myProfile?.avatar_url || null,
      },
    };

    setModerationNotice("");
    setText("");
    setComments((prev) => [...prev, optimisticComment]);

    setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: true });
    }, 60);

    try {
      const res = await socialService.addComment(post.id, trimmed);
      const isRejected = res?.moderation?.status === "rejected";

      if (isRejected) {
        setComments((prev) => prev.filter((c) => c.id !== tempId));
        setModerationNotice(
          res?.moderation?.message ||
            "Bình luận không phù hợp tiêu chuẩn cộng đồng nên không thể hiển thị.",
        );
        return;
      }

      if (res?.comment) {
        setComments((prev) => {
          const withoutDuplicate = prev.filter((c) => c.id !== res.comment.id);
          return withoutDuplicate.map((c) => (c.id === tempId ? res.comment : c));
        });
        if (typeof res.comments_count === "number") {
          onCommentAdded?.(post.id, res.comments_count);
        }
      } else {
        setComments((prev) => prev.filter((c) => c.id !== tempId));
      }
    } catch (err) {
      setComments((prev) => prev.filter((c) => c.id !== tempId));
      setText(trimmed);
      setModerationNotice(err?.message || "Không thể gửi bình luận lúc này. Vui lòng thử lại.");
    }
  };

  const publishedCount = comments.filter((c) => !c._optimisticStatus).length;

  return (
    <SnappyBottomSheet visible={visible} onClose={onClose} heightPercent={0.88}>
      <View style={styles.header}>
        <AppText style={styles.title}>Bình luận ({publishedCount})</AppText>
        <Pressable
          onPress={onClose}
          hitSlop={10}
          style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
          accessibilityLabel="Đóng bình luận"
        >
          <X size={20} color="#475569" />
        </Pressable>
      </View>

      {/* Thông báo khi AI từ chối bình luận vi phạm */}
      {moderationNotice ? (
        <View style={styles.moderationBanner}>
          <ShieldAlert size={16} color="#B45309" />
          <AppText style={styles.moderationBannerText}>{moderationNotice}</AppText>
          <Pressable onPress={() => setModerationNotice("")} hitSlop={8}>
            <X size={15} color="#92400E" />
          </Pressable>
        </View>
      ) : null}

      {isLoading ? (
        <SocialCommentsSkeleton count={5} />
      ) : (
        <FlatList
          ref={listRef}
          data={comments}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const isPosting = item._optimisticStatus === "posting";
            const isOwnComment =
              isPosting ||
              (myProfile?.user_id && Number(item.author?.id) === Number(myProfile.user_id));
            return (
              <View style={[styles.commentRow, isPosting && styles.commentRowPosting]}>
                <Pressable
                  disabled={isPosting || !item.author?.id}
                  onPress={() => {
                    onClose?.();
                    onPressAuthor?.(item.author?.id);
                  }}
                >
                  <SocialAvatar
                    uri={item.author?.avatar_url}
                    name={item.author?.display_name}
                    size={36}
                  />
                </Pressable>
                <View style={styles.commentBody}>
                  <View style={styles.commentMeta}>
                    <Pressable
                      disabled={isPosting || !item.author?.id}
                      onPress={() => {
                        onClose?.();
                        onPressAuthor?.(item.author?.id);
                      }}
                    >
                      <AppText style={styles.commentAuthor}>
                        {item.author?.display_name || "Du khách"}
                      </AppText>
                    </Pressable>
                    <AppText style={styles.commentHandle}>
                      @{item.author?.username || "traveler"}
                    </AppText>
                    {isPosting ? (
                      <View style={styles.postingPill}>
                        <ActivityIndicator size={10} color="#0284C7" />
                        <AppText style={styles.postingPillText}>Đang đăng...</AppText>
                      </View>
                    ) : (
                      <AppText style={styles.commentTime}>
                        · {formatRelativeTime(item.created_at)}
                      </AppText>
                    )}

                    {!isOwnComment && onReportComment ? (
                      <Pressable
                        onPress={() => onReportComment(item)}
                        hitSlop={8}
                        style={({ pressed }) => [
                          { marginLeft: "auto", padding: 2 },
                          pressed && styles.pressed,
                        ]}
                        accessibilityLabel="Báo cáo bình luận"
                      >
                        <Flag size={13.5} color="#94A3B8" />
                      </Pressable>
                    ) : null}
                  </View>
                  <AppText style={styles.commentText}>{item.content}</AppText>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <AppText style={styles.emptyTitle}>Chưa có bình luận nào</AppText>
              <AppText style={styles.emptyText}>Hãy mở lời chia sẻ cảm nhận đầu tiên nhé!</AppText>
            </View>
          }
        />
      )}

      <View style={styles.composerBar}>
        <SocialAvatar
          uri={myProfile?.avatar_url}
          name={myProfile?.display_name || "Bạn"}
          size={36}
        />
        <TextInput
          value={text}
          onChangeText={(val) => {
            setText(val);
            if (moderationNotice) setModerationNotice("");
          }}
          placeholder="Viết bình luận..."
          placeholderTextColor="#94A3B8"
          style={styles.input}
          maxLength={1000}
          returnKeyType="send"
          onSubmitEditing={handleSend}
        />
        <Pressable
          onPress={handleSend}
          disabled={!text.trim()}
          style={({ pressed }) => [
            styles.sendBtn,
            !text.trim() && styles.sendBtnDisabled,
            pressed && text.trim() && styles.pressed,
          ]}
          accessibilityLabel="Gửi bình luận"
        >
          <Send size={16} color="#FFFFFF" />
        </Pressable>
      </View>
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
  title: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.2,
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
    opacity: 0.72,
  },
  moderationBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: spacing.md,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
  },
  moderationBannerText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: "600",
    color: "#92400E",
  },
  listContent: {
    padding: spacing.md,
    gap: 16,
    paddingBottom: 24,
  },
  commentRow: {
    flexDirection: "row",
    gap: 10,
  },
  commentRowPosting: {
    opacity: 0.72,
  },
  commentBody: {
    flex: 1,
    gap: 4,
  },
  commentMeta: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 5,
  },
  commentAuthor: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#0F172A",
  },
  commentHandle: {
    fontSize: 12,
    color: "#64748B",
  },
  commentTime: {
    fontSize: 12,
    color: "#94A3B8",
  },
  postingPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#F0F9FF",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  postingPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#0369A1",
  },
  commentText: {
    fontSize: 14.5,
    lineHeight: 20.5,
    color: "#1E293B",
  },
  emptyBox: {
    paddingVertical: 48,
    alignItems: "center",
    gap: 4,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  emptyText: {
    fontSize: 13.5,
    color: "#64748B",
  },
  composerBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingTop: 10,
    paddingBottom: 6,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    backgroundColor: "#FFFFFF",
  },
  input: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 999,
    paddingHorizontal: 15,
    paddingVertical: 10,
    fontSize: 14.5,
    color: "#0F172A",
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#0F172A",
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: {
    backgroundColor: "#CBD5E1",
  },
});
