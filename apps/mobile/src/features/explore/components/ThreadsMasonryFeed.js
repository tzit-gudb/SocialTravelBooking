import React, { useMemo } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import {
  BadgeCheck,
  ChevronRight,
  Compass,
  Heart,
  MapPin,
  MessageCircle,
} from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import SocialAvatar from "../../social/components/SocialAvatar";
import { resolveMediaUrl } from "../../../lib/apiClient";
import { colors, radius, spacing } from "../../../theme/tokens";
import { formatRelativeTime } from "../models/exploreModel";

const MAX_FEATURED_POSTS = 6;

function resolvePostCover(post) {
  const mediaList = Array.isArray(post?.media) ? post.media : [];
  const first = mediaList[0] || post?.cover_media || null;
  const rawUrl = first?.thumbnail_url || first?.url || first?.media_url || null;
  const uri = rawUrl ? resolveMediaUrl(rawUrl) : null;
  const totalCount = Math.max(Number(post?.media_count || 0), mediaList.length);
  return { uri, extraCount: totalCount > 1 ? totalCount - 1 : 0 };
}

function FeaturedPostCompactCard({ post, onPressPost, onPressService }) {
  const { uri: coverUri, extraCount } = resolvePostCover(post);
  const hasImage = Boolean(coverUri);
  const displayName = post.author?.display_name || post.author?.name || "Tín đồ du lịch";
  const isVerified = Boolean(post.author?.is_verified);
  const serviceName = post.service?.name || post.service?.title || null;
  const locationName = post.location_name ? String(post.location_name).trim() : null;
  const tags = Array.isArray(post.tags) ? post.tags.slice(0, 2) : [];

  return (
    <Pressable
      onPress={() => onPressPost?.(post)}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      accessibilityRole="button"
    >
      {/* Ảnh bài viết thu gọn tỷ lệ sắc nét + badge +N ảnh */}
      {hasImage ? (
        <View style={styles.mediaWrapper}>
          <Image source={{ uri: coverUri }} style={styles.mediaImage} resizeMode="cover" />
          {extraCount > 0 ? (
            <View style={styles.multiBadge}>
              <AppText style={styles.multiBadgeText}>+{extraCount}</AppText>
            </View>
          ) : null}
          {locationName ? (
            <View style={styles.locationOverlay}>
              <MapPin size={10} color="#FFFFFF" />
              <AppText style={styles.locationOverlayText} numberOfLines={1}>
                {locationName}
              </AppText>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.cardBody}>
        {/* Header tác giả siêu gọn: Avatar + Tên + tick xanh + thời gian */}
        <View style={styles.authorRow}>
          <SocialAvatar uri={post.author?.avatar_url} name={displayName} size={22} />
          <View style={styles.authorTextCol}>
            <View style={styles.authorNameRow}>
              <AppText style={styles.authorName} numberOfLines={1}>
                {displayName}
              </AppText>
              {isVerified ? <BadgeCheck size={12} color={colors.brandPrimary} /> : null}
            </View>
          </View>
          <AppText style={styles.timeText}>{formatRelativeTime(post.created_at)}</AppText>
        </View>

        {/* Nội dung bài viết thu gọn giữ khung nhìn thoáng */}
        {post.content ? (
          <AppText style={styles.captionText} numberOfLines={hasImage ? 2 : 4}>
            {post.content}
          </AppText>
        ) : null}

        {/* Nếu bài không có ảnh nhưng có vị trí check-in */}
        {!hasImage && locationName ? (
          <View style={styles.locationInlineRow}>
            <MapPin size={11} color={colors.inkSubtle} />
            <AppText style={styles.locationInlineText} numberOfLines={1}>
              {locationName}
            </AppText>
          </View>
        ) : null}

        {/* Thẻ dịch vụ gắn kèm (bấm để xem chi tiết dịch vụ) */}
        {serviceName ? (
          <Pressable
            style={({ pressed }) => [styles.serviceChip, pressed && { opacity: 0.78 }]}
            onPress={() => onPressService?.(post.service)}
            hitSlop={4}
          >
            <Compass size={11} color={colors.brandPrimary} />
            <AppText style={styles.serviceChipText} numberOfLines={1}>
              {serviceName}
            </AppText>
          </Pressable>
        ) : null}

        {/* Tối đa 2 hashtag nhẹ cho bài không quá dày chữ */}
        {!hasImage && tags.length > 0 ? (
          <View style={styles.tagRow}>
            {tags.map((tag) => (
              <AppText key={tag.id || tag.name} style={styles.tagText} numberOfLines={1}>
                #{tag.display_name || tag.name}
              </AppText>
            ))}
          </View>
        ) : null}

        {/* Thanh tương tác thu gọn */}
        <View style={styles.footerRow}>
          <View style={styles.statItem}>
            <Heart size={12.5} color={colors.inkSubtle} />
            <AppText style={styles.statText}>{post.likes_count || 0}</AppText>
          </View>
          <View style={styles.statItem}>
            <MessageCircle size={12.5} color={colors.inkSubtle} />
            <AppText style={styles.statText}>{post.comments_count || 0}</AppText>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

/**
 * Mục Bài đăng nổi bật trên Trang chủ Khách du lịch:
 * - Hiển thị tối đa 6 bài viết công khai mới nhất
 * - Thiết kế thẻ 2 cột thu gọn giàu hình ảnh (ảnh + badge +N, avatar, vị trí, dịch vụ gắn thẻ, lượt thích/bình luận)
 * - Hiển thị được nhiều bài trong 1 khung màn hình mà không bị rối mắt
 */
export default function ThreadsMasonryFeed({
  posts = [],
  onPressPost,
  onPressService,
  onPressSeeAll,
}) {
  const { leftColumn, rightColumn, visibleCount } = useMemo(() => {
    const capped = Array.isArray(posts) ? posts.slice(0, MAX_FEATURED_POSTS) : [];
    const left = [];
    const right = [];
    let leftWeight = 0;
    let rightWeight = 0;

    capped.forEach((post) => {
      const { uri } = resolvePostCover(post);
      const hasMedia = Boolean(uri);
      const hasService = Boolean(post.service?.name || post.service?.title);
      const cardWeight = (hasMedia ? 2.1 : 1.05) + (hasService ? 0.35 : 0);

      if (leftWeight <= rightWeight) {
        left.push(post);
        leftWeight += cardWeight;
      } else {
        right.push(post);
        rightWeight += cardWeight;
      }
    });

    return { leftColumn: left, rightColumn: right, visibleCount: capped.length };
  }, [posts]);

  if (visibleCount === 0) {
    return null;
  }

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <View style={{ flex: 1 }}>
          <AppText style={styles.sectionTitle}>Bài đăng nổi bật</AppText>
          <AppText style={styles.sectionSubtitle}>
            Khoảnh khắc mới nhất từ cộng đồng du lịch
          </AppText>
        </View>
        <Pressable
          onPress={onPressSeeAll}
          style={({ pressed }) => [styles.seeAllBtn, pressed && { opacity: 0.7 }]}
        >
          <AppText style={styles.seeAllText}>Xem thêm</AppText>
          <ChevronRight size={15} color={colors.brandPrimary} />
        </Pressable>
      </View>

      <View style={styles.grid}>
        <View style={styles.col}>
          {leftColumn.map((post) => (
            <FeaturedPostCompactCard
              key={post.id}
              post={post}
              onPressPost={onPressPost}
              onPressService={onPressService}
            />
          ))}
        </View>
        <View style={styles.col}>
          {rightColumn.map((post) => (
            <FeaturedPostCompactCard
              key={post.id}
              post={post}
              onPressPost={onPressPost}
              onPressService={onPressService}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    paddingHorizontal: spacing.md,
    marginTop: spacing.lg,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginBottom: spacing.sm + 2,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.inkPrimary,
    letterSpacing: -0.2,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: colors.inkSubtle,
    marginTop: 2,
  },
  seeAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
    paddingLeft: 8,
  },
  seeAllText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.brandPrimary,
  },
  grid: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  col: {
    flex: 1,
    gap: 10,
  },
  card: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    overflow: "hidden",
  },
  cardPressed: {
    opacity: 0.92,
  },
  mediaWrapper: {
    width: "100%",
    height: 118,
    backgroundColor: colors.surfaceMuted,
    position: "relative",
  },
  mediaImage: {
    width: "100%",
    height: "100%",
  },
  multiBadge: {
    position: "absolute",
    top: 7,
    right: 7,
    backgroundColor: "rgba(15, 23, 42, 0.72)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  multiBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  locationOverlay: {
    position: "absolute",
    left: 7,
    bottom: 7,
    maxWidth: "86%",
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "rgba(15, 23, 42, 0.68)",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  locationOverlayText: {
    fontSize: 10,
    fontWeight: "600",
    color: "#FFFFFF",
    flexShrink: 1,
  },
  cardBody: {
    padding: 10,
    gap: 6,
  },
  authorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  authorTextCol: {
    flex: 1,
    minWidth: 0,
  },
  authorNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  authorName: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.inkPrimary,
    flexShrink: 1,
  },
  timeText: {
    fontSize: 10.5,
    color: colors.inkSubtle,
  },
  captionText: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.inkBody,
  },
  locationInlineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  locationInlineText: {
    fontSize: 11,
    color: colors.inkSubtle,
    flexShrink: 1,
  },
  serviceChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.brandSubtle,
    borderWidth: 1,
    borderColor: colors.brandLight,
    borderRadius: radius.full,
    paddingHorizontal: 7,
    paddingVertical: 3,
    alignSelf: "flex-start",
    maxWidth: "100%",
  },
  serviceChipText: {
    fontSize: 10.5,
    fontWeight: "600",
    color: colors.brandPrimary,
    flexShrink: 1,
  },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
  },
  tagText: {
    fontSize: 10.5,
    fontWeight: "600",
    color: colors.brandPrimary,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingTop: 5,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
  },
  statItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3.5,
  },
  statText: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.inkSubtle,
  },
});
