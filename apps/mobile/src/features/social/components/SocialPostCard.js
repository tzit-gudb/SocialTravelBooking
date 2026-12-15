import React, { memo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, Share, StyleSheet, View } from "react-native";
import {
  AlertCircle,
  BadgeCheck,
  Bookmark,
  Calendar,
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  Flag,
  Flame,
  Heart,
  Lock,
  MapPin,
  MessageCircle,
  Send,
  Trash2,
  Users,
  X,
} from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { colors, radius, spacing } from "../../../theme/tokens";
import { formatRelativeTime } from "../../explore/models/exploreModel";
import SocialAvatar from "./SocialAvatar";
import SocialMediaGallery from "./SocialMediaGallery";

/**
 * Thẻ bài viết phong cách Threads / Instagram:
 * - Hỗ trợ hiển thị trạng thái "Đang đăng..." (optimistic publishing + AI kiểm duyệt ngầm)
 * - Thư viện ảnh thích ứng đa tỷ lệ (SocialMediaGallery) + Lightbox toàn màn hình
 * - Phản hồi chạm mượt mà, bố cục thoáng rõ, thẻ địa điểm & dịch vụ đặt chỗ nổi bật
 */
function SocialPostCard({
  post,
  onToggleLike,
  onToggleSave,
  onOpenComments,
  onToggleFollow,
  onDeletePost,
  onPressTag,
  onPressService,
  onCloneItinerary,
  onDismissOptimistic,
  onPressAuthor,
  onReportPost,
}) {
  const [expandItinerary, setExpandItinerary] = useState(false);
  const [isCloningItin, setIsCloningItin] = useState(false);
  const authorName = post?.author?.display_name || "Du khách";
  const authorHandle = post?.author?.username || "traveler";
  const mediaList = Array.isArray(post?.media) ? post.media : [];
  const tagsList = Array.isArray(post?.tags) ? post.tags : [];
  const sharedItinerary = post?.shared_itinerary || null;

  const handleClonePress = async () => {
    if (!sharedItinerary || !onCloneItinerary || isCloningItin) return;
    setIsCloningItin(true);
    try {
      await onCloneItinerary(sharedItinerary);
    } finally {
      setIsCloningItin(false);
    }
  };

  const isPosting = post?._optimisticStatus === "posting";
  const isFailed = post?._optimisticStatus === "failed";
  const isOptimistic = isPosting || isFailed;

  const handleShare = async () => {
    if (isOptimistic) return;
    try {
      await Share.share({
        message: `${authorName} (@${authorHandle}) trên Social Travel Booking:\n"${post?.content || ""}"`,
      });
    } catch {
      // Người dùng hủy chia sẻ
    }
  };

  const confirmDelete = () => {
    if (isOptimistic) {
      onDismissOptimistic?.(post.id);
      return;
    }
    Alert.alert("Xóa bài viết", "Bạn có chắc muốn xóa bài đăng này không?", [
      { text: "Hủy", style: "cancel" },
      {
        text: "Xóa",
        style: "destructive",
        onPress: () => onDeletePost?.(post.id),
      },
    ]);
  };

  return (
    <View style={[styles.card, isPosting && styles.cardPosting, isFailed && styles.cardFailed]}>
      {/* Thanh trạng thái "Đang đăng" hoặc thông báo lỗi */}
      {isPosting ? (
        <View style={styles.statusBannerPosting}>
          <ActivityIndicator size="small" color="#0284C7" />
          <AppText style={styles.statusBannerPostingText}>
            {post._optimisticLabel || "Đang đăng bài viết..."}
          </AppText>
        </View>
      ) : null}

      {isFailed ? (
        <View style={styles.statusBannerFailed}>
          <AlertCircle size={15} color="#BE123C" />
          <AppText style={styles.statusBannerFailedText} numberOfLines={2}>
            {post._optimisticError || "Không thể đăng bài viết này."}
          </AppText>
          <Pressable
            onPress={() => onDismissOptimistic?.(post.id)}
            hitSlop={10}
            style={styles.dismissOptimisticBtn}
          >
            <X size={15} color="#9F1239" />
          </Pressable>
        </View>
      ) : null}

      <View style={styles.rowWrap}>
        {/* Cột trái: Avatar + đường nối dọc phong cách Threads */}
        <View style={styles.leftRail}>
          <Pressable
            disabled={isOptimistic || !post?.author?.id}
            onPress={() => onPressAuthor?.(post?.author?.id)}
            accessibilityLabel={`Xem trang cá nhân ${authorName}`}
          >
            <SocialAvatar uri={post?.author?.avatar_url} name={authorName} size={40} />
          </Pressable>
          <View style={styles.threadLine} />
        </View>

        {/* Cột phải: Nội dung & Tương tác */}
        <View style={[styles.body, isPosting && styles.bodyDimmed]}>
          {/* Header thông tin tác giả */}
          <View style={styles.headerRow}>
            <Pressable
              style={styles.authorBlock}
              disabled={isOptimistic || !post?.author?.id}
              onPress={() => onPressAuthor?.(post?.author?.id)}
            >
              <View style={styles.nameLine}>
                <AppText style={styles.displayName} numberOfLines={1}>
                  {authorName}
                </AppText>
                {post?.author?.is_verified ? <BadgeCheck size={15} color="#0284C7" /> : null}
                <AppText style={styles.timeText}>
                  · {isPosting ? "Đang đăng" : formatRelativeTime(post?.created_at)}
                </AppText>
                {post?.visibility === "followers" ? (
                  <Users size={12} color="#64748B" />
                ) : post?.visibility === "private" ? (
                  <Lock size={12} color="#64748B" />
                ) : null}
              </View>
              <AppText style={styles.handleText} numberOfLines={1}>
                @{authorHandle}
              </AppText>
            </Pressable>

            {isOptimistic ? null : post?.is_owner ? (
              <Pressable
                onPress={confirmDelete}
                hitSlop={10}
                style={({ pressed }) => [styles.deleteBtn, pressed && styles.iconPressed]}
                accessibilityLabel="Xóa bài viết"
              >
                <Trash2 size={16} color="#94A3B8" />
              </Pressable>
            ) : (
              <Pressable
                onPress={() => onToggleFollow?.(post?.author?.id)}
                style={({ pressed }) => [
                  styles.followBtn,
                  post?.is_following_author && styles.followBtnActive,
                  pressed && styles.btnPressed,
                ]}
              >
                <AppText
                  style={[
                    styles.followBtnText,
                    post?.is_following_author && styles.followBtnTextActive,
                  ]}
                >
                  {post?.is_following_author ? "Đang theo dõi" : "Theo dõi"}
                </AppText>
              </Pressable>
            )}
          </View>

          {/* Nội dung bài viết */}
          {post?.content ? <AppText style={styles.content}>{post.content}</AppText> : null}

          {/* Hashtags */}
          {tagsList.length > 0 ? (
            <View style={styles.tagsRow}>
              {tagsList.map((tag) => (
                <Pressable
                  key={String(tag.id || tag.name)}
                  disabled={isOptimistic}
                  onPress={() => onPressTag?.(tag.name)}
                  style={({ pressed }) => [styles.tagPill, pressed && styles.btnPressed]}
                >
                  <AppText style={styles.tagText}>#{tag.display_name || tag.name}</AppText>
                </Pressable>
              ))}
            </View>
          ) : null}

          {/* Thư viện ảnh thích ứng đa tỷ lệ + Lightbox toàn màn hình */}
          {mediaList.length > 0 ? <SocialMediaGallery media={mediaList} /> : null}

          {/* Thẻ Lịch Trình Du Lịch tương tác đính kèm bài đăng MXH */}
          {sharedItinerary ? (
            <View style={styles.itinCard}>
              <View style={styles.itinHeader}>
                <View style={styles.itinBadge}>
                  <Calendar size={12} color="#0369A1" />
                  <AppText style={styles.itinBadgeText}>
                    Lịch trình {sharedItinerary.days_count} ngày
                  </AppText>
                </View>
                <View style={styles.itinUsePill}>
                  <Flame size={11} color="#EA580C" />
                  <AppText style={styles.itinUseText}>
                    {sharedItinerary.clones_count || 0} lượt dùng
                  </AppText>
                </View>
              </View>

              <AppText style={styles.itinTitle} numberOfLines={2}>
                {sharedItinerary.title}
              </AppText>

              <AppText style={styles.itinMeta}>
                {sharedItinerary.province_name} · {sharedItinerary.travelers_count} người ·{" "}
                {Number(sharedItinerary.total_distance_km || 0).toFixed(1)} km · Dự trù ~
                {Number(sharedItinerary.total_estimated_cost_vnd || 0).toLocaleString("vi-VN")} ₫
              </AppText>

              {(sharedItinerary.days || [])
                .slice(0, expandItinerary ? sharedItinerary.days.length : 1)
                .map((d) => (
                  <View key={d.day_number} style={styles.itinDayBlock}>
                    <AppText style={styles.itinDayTitle}>
                      Ngày {d.day_number} ({(d.items || []).length} điểm)
                    </AppText>
                    {(d.items || []).map((st, idx) => (
                      <View key={st.id || idx} style={styles.itinStopRow}>
                        <AppText style={styles.itinStopTime}>{st.start_time || "08:00"}</AppText>
                        <AppText style={styles.itinStopName} numberOfLines={1}>
                          {st.custom_name}
                        </AppText>
                        {st.is_bookable_stb ? (
                          <View style={styles.itinStbChip}>
                            <AppText style={styles.itinStbChipText}>STB</AppText>
                          </View>
                        ) : null}
                      </View>
                    ))}
                  </View>
                ))}

              {(sharedItinerary.days || []).length > 1 ? (
                <Pressable
                  onPress={() => setExpandItinerary((v) => !v)}
                  style={styles.itinExpandBtn}
                >
                  {expandItinerary ? (
                    <ChevronUp size={14} color={colors.brandPrimary} />
                  ) : (
                    <ChevronDown size={14} color={colors.brandPrimary} />
                  )}
                  <AppText style={styles.itinExpandText}>
                    {expandItinerary
                      ? "Thu gọn lịch trình"
                      : `Xem đầy đủ ${sharedItinerary.days.length} ngày`}
                  </AppText>
                </Pressable>
              ) : null}

              {onCloneItinerary && !isOptimistic ? (
                <Pressable
                  onPress={handleClonePress}
                  disabled={isCloningItin}
                  style={({ pressed }) => [
                    styles.itinCloneBtn,
                    isCloningItin && { opacity: 0.7 },
                    pressed && { opacity: 0.9 },
                  ]}
                >
                  {isCloningItin ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Copy size={14} color="#FFFFFF" />
                      <AppText style={styles.itinCloneText}>
                        Sao chép vào lịch trình của tôi
                      </AppText>
                    </>
                  )}
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {/* Địa điểm check-in & Dịch vụ Booking liên kết */}
          {post?.location_name || post?.service ? (
            <View style={styles.metaChips}>
              {post?.location_name ? (
                <View style={styles.locationChip}>
                  <MapPin size={12.5} color="#475569" />
                  <AppText style={styles.locationText} numberOfLines={1}>
                    {post.location_name}
                  </AppText>
                </View>
              ) : null}

              {post?.service ? (
                <Pressable
                  disabled={isOptimistic}
                  onPress={() => onPressService?.(post.service)}
                  style={({ pressed }) => [styles.serviceChip, pressed && styles.btnPressed]}
                >
                  <Compass size={13} color={colors.brandPrimary} />
                  <AppText style={styles.serviceText} numberOfLines={1}>
                    {post.service.name}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {/* Thanh hành động Threads / Instagram */}
          {!isOptimistic ? (
            <View style={styles.actionsBar}>
              <Pressable
                onPress={() => onToggleLike?.(post.id)}
                hitSlop={8}
                style={({ pressed }) => [styles.actionItem, pressed && styles.iconPressed]}
                accessibilityLabel="Thả tim"
              >
                <Heart
                  size={20}
                  strokeWidth={post?.is_liked ? 2.2 : 1.9}
                  color={post?.is_liked ? "#E11D48" : "#1E293B"}
                  fill={post?.is_liked ? "#E11D48" : "transparent"}
                />
                {post?.likes_count > 0 ? (
                  <AppText style={[styles.actionCount, post?.is_liked && styles.likedCount]}>
                    {post.likes_count}
                  </AppText>
                ) : null}
              </Pressable>

              <Pressable
                onPress={() => onOpenComments?.(post)}
                hitSlop={8}
                style={({ pressed }) => [styles.actionItem, pressed && styles.iconPressed]}
                accessibilityLabel="Bình luận"
              >
                <MessageCircle size={20} strokeWidth={1.9} color="#1E293B" />
                {post?.comments_count > 0 ? (
                  <AppText style={styles.actionCount}>{post.comments_count}</AppText>
                ) : null}
              </Pressable>

              <Pressable
                onPress={() => onToggleSave?.(post.id)}
                hitSlop={8}
                style={({ pressed }) => [styles.actionItem, pressed && styles.iconPressed]}
                accessibilityLabel="Lưu bài viết"
              >
                <Bookmark
                  size={19}
                  strokeWidth={1.9}
                  color="#1E293B"
                  fill={post?.is_saved ? "#0F172A" : "transparent"}
                />
              </Pressable>

              <Pressable
                onPress={handleShare}
                hitSlop={8}
                style={({ pressed }) => [styles.actionItem, pressed && styles.iconPressed]}
                accessibilityLabel="Chia sẻ"
              >
                <Send size={18} strokeWidth={1.9} color="#1E293B" />
              </Pressable>

              {!post?.is_owner && onReportPost ? (
                <Pressable
                  onPress={() => onReportPost(post)}
                  hitSlop={8}
                  style={({ pressed }) => [
                    styles.actionItem,
                    { marginLeft: "auto" },
                    pressed && styles.iconPressed,
                  ]}
                  accessibilityLabel="Báo cáo bài viết vi phạm"
                >
                  <Flag size={17} strokeWidth={1.9} color="#94A3B8" />
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: spacing.md,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    backgroundColor: "#FFFFFF",
    gap: 10,
  },
  cardPosting: {
    backgroundColor: "#FAFCFF",
  },
  cardFailed: {
    backgroundColor: "#FFF5F7",
  },
  statusBannerPosting: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#F0F9FF",
    borderWidth: 1,
    borderColor: "#BAE6FD",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  statusBannerPostingText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#0369A1",
    flex: 1,
  },
  statusBannerFailed: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFE4E6",
    borderWidth: 1,
    borderColor: "#FECDD3",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  statusBannerFailedText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#9F1239",
    flex: 1,
    lineHeight: 17,
  },
  dismissOptimisticBtn: {
    padding: 4,
  },
  rowWrap: {
    flexDirection: "row",
    gap: 12,
  },
  leftRail: {
    width: 40,
    alignItems: "center",
  },
  threadLine: {
    width: 2,
    flex: 1,
    minHeight: 16,
    backgroundColor: "#E2E8F0",
    marginTop: 8,
    borderRadius: 1,
  },
  body: {
    flex: 1,
    gap: 8,
  },
  bodyDimmed: {
    opacity: 0.72,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  authorBlock: {
    flex: 1,
    gap: 1,
  },
  nameLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flexWrap: "wrap",
  },
  displayName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
    letterSpacing: -0.2,
  },
  timeText: {
    fontSize: 12.5,
    color: "#94A3B8",
  },
  handleText: {
    fontSize: 12.5,
    color: "#64748B",
  },
  followBtn: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: "#0F172A",
  },
  followBtnActive: {
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  followBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  followBtnTextActive: {
    color: "#334155",
  },
  deleteBtn: {
    padding: 6,
    borderRadius: 999,
  },
  content: {
    fontSize: 15,
    lineHeight: 22,
    color: "#0F172A",
    letterSpacing: -0.1,
  },
  tagsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  tagPill: {
    backgroundColor: "#F0F9FF",
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  tagText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#0284C7",
  },
  metaChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 2,
  },
  locationChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: "100%",
  },
  locationText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
    flexShrink: 1,
  },
  serviceChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#F0F9FF",
    borderWidth: 1,
    borderColor: "#BAE6FD",
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: "100%",
  },
  serviceText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.brandPrimary,
    flexShrink: 1,
  },
  actionsBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
    paddingTop: 4,
  },
  actionItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 2,
    minHeight: 34,
  },
  actionCount: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
  },
  likedCount: {
    color: "#E11D48",
  },
  iconPressed: {
    opacity: 0.55,
    transform: [{ scale: 0.92 }],
  },
  btnPressed: {
    opacity: 0.8,
  },
  itinCard: {
    marginTop: 6,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 16,
    padding: 12,
    gap: 8,
  },
  itinHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  itinBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#E0F2FE",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  itinBadgeText: { fontSize: 11, fontWeight: "700", color: "#0369A1" },
  itinUsePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FFEDD5",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  itinUseText: { fontSize: 11, fontWeight: "700", color: "#C2410C" },
  itinTitle: { fontSize: 15, fontWeight: "700", color: "#0F172A", lineHeight: 20 },
  itinMeta: { fontSize: 12, color: "#475569", lineHeight: 17 },
  itinDayBlock: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 9,
    gap: 5,
  },
  itinDayTitle: { fontSize: 12.5, fontWeight: "700", color: "#0284C7" },
  itinStopRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  itinStopTime: { fontSize: 11.5, fontWeight: "700", color: "#64748B", width: 42 },
  itinStopName: { flex: 1, fontSize: 12.5, color: "#1E293B", fontWeight: "500" },
  itinStbChip: {
    backgroundColor: "#FFEDD5",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
  itinStbChipText: { fontSize: 10, fontWeight: "700", color: "#EA580C" },
  itinExpandBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 4,
  },
  itinExpandText: { fontSize: 12.5, fontWeight: "700", color: colors.brandPrimary },
  itinCloneBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.brandPrimary,
    minHeight: 40,
    borderRadius: 12,
    marginTop: 2,
  },
  itinCloneText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
});

export default memo(SocialPostCard);
