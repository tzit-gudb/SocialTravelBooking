import React from "react";
import { StyleSheet, View } from "react-native";
import Skeleton from "../../../components/common/Skeleton";
import { spacing } from "../../../theme/tokens";

/**
 * Khung xương tải nội dung chuẩn Threads cho bài đăng bảng tin Social.
 */
export function SocialFeedSkeleton({ count = 3 }) {
  return (
    <View style={styles.container}>
      {Array.from({ length: count }).map((_, idx) => (
        <View key={`post-skel-${idx}`} style={styles.postCard}>
          <Skeleton width={40} height={40} borderRadius={20} />
          <View style={styles.postBody}>
            <View style={styles.metaRow}>
              <Skeleton width={120} height={13} borderRadius={6} />
              <Skeleton width={56} height={11} borderRadius={5} />
            </View>
            <Skeleton width="92%" height={13} borderRadius={6} />
            <Skeleton width="70%" height={13} borderRadius={6} />
            {idx === 0 ? <Skeleton width="100%" height={190} borderRadius={16} /> : null}
            <View style={styles.actionRow}>
              <Skeleton width={32} height={14} borderRadius={7} />
              <Skeleton width={32} height={14} borderRadius={7} />
              <Skeleton width={24} height={14} borderRadius={7} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Khung xương tải bình luận trong CommentsBottomSheet.
 */
export function SocialCommentsSkeleton({ count = 4 }) {
  return (
    <View style={styles.commentList}>
      {Array.from({ length: count }).map((_, idx) => (
        <View key={`cmt-skel-${idx}`} style={styles.commentRow}>
          <Skeleton width={34} height={34} borderRadius={17} />
          <View style={styles.commentBody}>
            <View style={styles.metaRow}>
              <Skeleton width={96} height={12} borderRadius={6} />
              <Skeleton width={54} height={10} borderRadius={5} />
            </View>
            <Skeleton width={idx % 2 === 0 ? "88%" : "68%"} height={13} borderRadius={6} />
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Khung xương tải danh sách dòng (Hoạt động / Tìm kiếm tài khoản).
 */
export function SocialListSkeleton({ count = 5 }) {
  return (
    <View style={styles.container}>
      {Array.from({ length: count }).map((_, idx) => (
        <View key={`row-skel-${idx}`} style={styles.listRow}>
          <Skeleton width={44} height={44} borderRadius={22} />
          <View style={styles.commentBody}>
            <Skeleton width="62%" height={13} borderRadius={6} />
            <Skeleton width="42%" height={11} borderRadius={5} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  postCard: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  postBody: {
    flex: 1,
    gap: 9,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
    marginTop: 4,
  },
  commentList: {
    padding: spacing.md,
    gap: 16,
  },
  commentRow: {
    flexDirection: "row",
    gap: 10,
  },
  commentBody: {
    flex: 1,
    gap: 7,
    justifyContent: "center",
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#F8FAFC",
  },
});
