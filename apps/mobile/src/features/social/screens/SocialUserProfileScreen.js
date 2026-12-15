import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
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
  BadgeCheck,
  Calendar,
  Copy,
  Flame,
  Globe,
  Map,
  UserCheck,
  UserPlus,
} from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { colors, radius, spacing } from "../../../theme/tokens";
import tripPlannerApi from "../../trip-planner/services/tripPlannerApi";
import socialService from "../services/socialService";
import CommentsBottomSheet from "../components/CommentsBottomSheet";
import ReportContentModal from "../components/ReportContentModal";
import SocialAvatar from "../components/SocialAvatar";
import SocialPostCard from "../components/SocialPostCard";
import { SocialFeedSkeleton } from "../components/SocialSkeletons";

/**
 * Màn hình Trang cá nhân của một người dùng MXH khác:
 * - Ảnh bìa, avatar, tích xanh, bio, thống kê Bài viết / Người theo dõi / Đang theo dõi, nút Theo dõi
 * - 2 tab: Bài viết & Lịch trình đã chia sẻ (hỗ trợ sao chép lịch trình, bình luận & báo cáo lá cờ)
 */
export default function SocialUserProfileScreen({ route, navigation }) {
  const userId = route?.params?.userId;

  const [profile, setProfile] = useState(null);
  const [myProfile, setMyProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [itineraries, setItineraries] = useState([]);
  const [activeTab, setActiveTab] = useState("posts"); // 'posts' | 'itineraries'
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isTogglingFollow, setIsTogglingFollow] = useState(false);
  const [cloningId, setCloningId] = useState(null);

  const [activeCommentPost, setActiveCommentPost] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);

  const loadAll = useCallback(
    async (refresh = false) => {
      if (!userId) return;
      if (refresh) setIsRefreshing(true);
      else setIsLoading(true);
      try {
        const [profData, postsData, itinData, myProfRes] = await Promise.all([
          socialService.getUserProfile(userId),
          socialService.getUserPosts(userId, { perPage: 25 }),
          socialService.getUserItineraries(userId),
          socialService.getMyProfile().catch(() => null),
        ]);
        setProfile(profData);
        setPosts(postsData?.items || []);
        setItineraries(itinData || []);
        if (myProfRes?.profile) setMyProfile(myProfRes.profile);
      } catch (err) {
        Alert.alert("Lỗi", err?.message || "Không thể tải trang cá nhân người dùng này.");
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [userId],
  );

  useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  const handleToggleFollow = async () => {
    if (!profile?.user_id || profile?.is_owner || isTogglingFollow) return;
    setIsTogglingFollow(true);
    try {
      const res = await socialService.toggleFollow(profile.user_id);
      if (res) {
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                is_following: res.is_following,
                followers_count: res.followers_count,
              }
            : prev,
        );
        setPosts((prev) =>
          prev.map((p) =>
            p.author?.id === profile.user_id ? { ...p, is_following_author: res.is_following } : p,
          ),
        );
      }
    } catch (err) {
      Alert.alert("Thông báo", err?.message || "Không thể cập nhật trạng thái theo dõi.");
    } finally {
      setIsTogglingFollow(false);
    }
  };

  const handleToggleLike = async (postId) => {
    try {
      const res = await socialService.toggleLike(postId);
      if (res) {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === postId ? { ...p, is_liked: res.is_liked, likes_count: res.likes_count } : p,
          ),
        );
      }
    } catch {
      // ignore
    }
  };

  const handleToggleSave = async (postId) => {
    try {
      const res = await socialService.toggleSave(postId);
      if (res) {
        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, is_saved: res.is_saved } : p)),
        );
      }
    } catch {
      // ignore
    }
  };

  const handleCloneItinerary = async (itin) => {
    if (!itin?.id || cloningId) return;
    setCloningId(itin.id);
    try {
      const res = await tripPlannerApi.cloneItinerary(itin.id, {});
      if (res?.data?.id) {
        navigation.navigate("TripDetail", {
          itineraryId: res.data.id,
          initialItinerary: res.data,
        });
      }
    } catch (err) {
      Alert.alert("Không thể sao chép", err?.message || "Vui lòng thử lại sau.");
    } finally {
      setCloningId(null);
    }
  };

  const handleOpenProfile = (targetId) => {
    if (!targetId || Number(targetId) === Number(userId)) return;
    navigation.push("SocialUserProfile", { userId: targetId });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <StatusBar style="dark" />

      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          hitSlop={10}
          accessibilityLabel="Quay lại"
        >
          <ArrowLeft size={21} color="#0F172A" />
        </Pressable>
        <AppText style={styles.headerTitle} numberOfLines={1}>
          {profile?.display_name || "Hồ sơ du khách"}
        </AppText>
        <View style={{ width: 38 }} />
      </View>

      {isLoading ? (
        <SocialFeedSkeleton count={3} />
      ) : !profile ? (
        <View style={styles.emptyBox}>
          <AppText style={styles.emptyTitle}>Không tìm thấy tài khoản</AppText>
          <AppText style={styles.emptyDesc}>
            Tài khoản này chưa khởi tạo hồ sơ mạng xã hội hoặc đã bị tạm ẩn.
          </AppText>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={() => loadAll(true)} />
          }
          contentContainerStyle={styles.scrollContent}
        >
          {/* Ảnh bìa */}
          <View style={styles.coverBox}>
            {profile.cover_photo_url ? (
              <Image source={{ uri: profile.cover_photo_url }} style={styles.coverImg} />
            ) : (
              <View style={styles.coverFallback} />
            )}
          </View>

          {/* Khối thông tin hồ sơ */}
          <View style={styles.profileCard}>
            <View style={styles.avatarRow}>
              <View style={styles.avatarRing}>
                <SocialAvatar uri={profile.avatar_url} name={profile.display_name} size={76} />
              </View>

              {!profile.is_owner ? (
                <Pressable
                  onPress={handleToggleFollow}
                  disabled={isTogglingFollow}
                  style={({ pressed }) => [
                    styles.followBtn,
                    profile.is_following && styles.followBtnActive,
                    pressed && styles.pressed,
                  ]}
                >
                  {isTogglingFollow ? (
                    <ActivityIndicator
                      size="small"
                      color={profile.is_following ? "#334155" : "#FFFFFF"}
                    />
                  ) : profile.is_following ? (
                    <>
                      <UserCheck size={15} color="#334155" />
                      <AppText style={styles.followBtnTextActive}>Đang theo dõi</AppText>
                    </>
                  ) : (
                    <>
                      <UserPlus size={15} color="#FFFFFF" />
                      <AppText style={styles.followBtnText}>Theo dõi</AppText>
                    </>
                  )}
                </Pressable>
              ) : null}
            </View>

            <View style={styles.nameRow}>
              <AppText style={styles.displayName}>{profile.display_name}</AppText>
              {profile.is_verified ? <BadgeCheck size={18} color="#0284C7" /> : null}
            </View>
            <AppText style={styles.username}>@{profile.username}</AppText>

            {profile.bio ? <AppText style={styles.bio}>{profile.bio}</AppText> : null}

            {profile.website_url ? (
              <View style={styles.websiteRow}>
                <Globe size={13} color={colors.brandPrimary} />
                <AppText style={styles.websiteText} numberOfLines={1}>
                  {profile.website_url}
                </AppText>
              </View>
            ) : null}

            {/* Thống kê */}
            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <AppText style={styles.statVal}>{profile.posts_count ?? 0}</AppText>
                <AppText style={styles.statLbl}>Bài viết</AppText>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBox}>
                <AppText style={styles.statVal}>{profile.followers_count ?? 0}</AppText>
                <AppText style={styles.statLbl}>Người theo dõi</AppText>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBox}>
                <AppText style={styles.statVal}>{profile.following_count ?? 0}</AppText>
                <AppText style={styles.statLbl}>Đang theo dõi</AppText>
              </View>
            </View>
          </View>

          {/* Thanh 2 Tab */}
          <View style={styles.tabsRow}>
            <Pressable
              onPress={() => setActiveTab("posts")}
              style={[styles.tabBtn, activeTab === "posts" && styles.tabBtnActive]}
            >
              <AppText style={[styles.tabText, activeTab === "posts" && styles.tabTextActive]}>
                Bài viết ({posts.length})
              </AppText>
            </Pressable>
            <Pressable
              onPress={() => setActiveTab("itineraries")}
              style={[styles.tabBtn, activeTab === "itineraries" && styles.tabBtnActive]}
            >
              <AppText
                style={[styles.tabText, activeTab === "itineraries" && styles.tabTextActive]}
              >
                Lịch trình đã chia sẻ ({itineraries.length})
              </AppText>
            </Pressable>
          </View>

          {/* Nội dung theo Tab */}
          {activeTab === "posts" ? (
            posts.length === 0 ? (
              <View style={styles.emptyBox}>
                <AppText style={styles.emptyTitle}>Chưa có bài viết công khai</AppText>
                <AppText style={styles.emptyDesc}>
                  Người dùng này chưa đăng tải bài viết nào.
                </AppText>
              </View>
            ) : (
              posts.map((post) => (
                <SocialPostCard
                  key={String(post.id)}
                  post={post}
                  onToggleLike={handleToggleLike}
                  onToggleSave={handleToggleSave}
                  onOpenComments={(p) => setActiveCommentPost(p)}
                  onToggleFollow={handleToggleFollow}
                  onPressAuthor={handleOpenProfile}
                  onReportPost={(p) =>
                    setReportTarget({
                      type: "post",
                      id: p.id,
                      excerpt: p.content,
                      authorName: p.author?.display_name,
                    })
                  }
                  onPressService={(svc) =>
                    navigation.navigate("Detail", { serviceId: svc.id, tour: svc })
                  }
                  onCloneItinerary={handleCloneItinerary}
                />
              ))
            )
          ) : itineraries.length === 0 ? (
            <View style={styles.emptyBox}>
              <Map size={28} color="#94A3B8" />
              <AppText style={styles.emptyTitle}>Chưa có lịch trình công khai</AppText>
              <AppText style={styles.emptyDesc}>
                Các lịch trình được chia sẻ công khai của người dùng này sẽ hiển thị tại đây.
              </AppText>
            </View>
          ) : (
            <View style={styles.itinList}>
              {itineraries.map((itin) => (
                <View key={String(itin.id)} style={styles.itinCard}>
                  <View style={styles.itinHeader}>
                    <View style={styles.itinBadge}>
                      <Calendar size={12} color="#0369A1" />
                      <AppText style={styles.itinBadgeText}>
                        {itin.days_count} ngày · {itin.province_name}
                      </AppText>
                    </View>
                    <View style={styles.itinUsePill}>
                      <Flame size={11} color="#EA580C" />
                      <AppText style={styles.itinUseText}>
                        {itin.clones_count || 0} lượt dùng
                      </AppText>
                    </View>
                  </View>

                  <AppText style={styles.itinTitle}>{itin.title}</AppText>
                  <AppText style={styles.itinMeta}>
                    {itin.travelers_count} người · {itin.items_count} điểm đến ·{" "}
                    {Number(itin.total_distance_km || 0).toFixed(1)} km · Dự trù ~
                    {Number(itin.total_estimated_cost_vnd || 0).toLocaleString("vi-VN")} ₫
                  </AppText>

                  <Pressable
                    onPress={() => handleCloneItinerary(itin)}
                    disabled={cloningId === itin.id}
                    style={({ pressed }) => [
                      styles.cloneBtn,
                      pressed && styles.pressed,
                      cloningId === itin.id && { opacity: 0.7 },
                    ]}
                  >
                    {cloningId === itin.id ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Copy size={14} color="#FFFFFF" />
                        <AppText style={styles.cloneBtnText}>
                          Sao chép vào lịch trình của tôi
                        </AppText>
                      </>
                    )}
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      )}

      <CommentsBottomSheet
        visible={Boolean(activeCommentPost)}
        post={activeCommentPost}
        myProfile={myProfile}
        onClose={() => setActiveCommentPost(null)}
        onPressAuthor={handleOpenProfile}
        onReportComment={(comment) => {
          setActiveCommentPost(null);
          setTimeout(() => {
            setReportTarget({
              type: "comment",
              id: comment.id,
              excerpt: comment.content,
              authorName: comment.author?.display_name,
            });
          }, 220);
        }}
        onCommentAdded={(postId, nextCount) => {
          setPosts((prev) =>
            prev.map((p) => (p.id === postId ? { ...p, comments_count: nextCount } : p)),
          );
        }}
      />

      <ReportContentModal
        visible={Boolean(reportTarget)}
        target={reportTarget}
        onClose={() => setReportTarget(null)}
      />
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
    height: 52,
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
    flex: 1,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  pressed: {
    opacity: 0.78,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  coverBox: {
    height: 112,
    width: "100%",
    backgroundColor: "#0284C7",
  },
  coverImg: {
    width: "100%",
    height: "100%",
  },
  coverFallback: {
    flex: 1,
    backgroundColor: "#0369A1",
  },
  profileCard: {
    paddingHorizontal: spacing.md,
    paddingBottom: 16,
    backgroundColor: "#FFFFFF",
  },
  avatarRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginTop: -36,
    marginBottom: 10,
  },
  avatarRing: {
    padding: 3,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
  },
  followBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: radius.full,
    backgroundColor: "#0F172A",
    minHeight: 38,
  },
  followBtnActive: {
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  followBtnText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  followBtnTextActive: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#334155",
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  displayName: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A",
  },
  username: {
    fontSize: 13.5,
    color: "#64748B",
    marginTop: 2,
  },
  bio: {
    fontSize: 14,
    color: "#334155",
    lineHeight: 20,
    marginTop: 8,
  },
  websiteRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 6,
  },
  websiteText: {
    fontSize: 13,
    color: colors.brandPrimary,
    fontWeight: "600",
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    marginTop: 14,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  statBox: {
    alignItems: "center",
    flex: 1,
  },
  statVal: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  statLbl: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: "#E2E8F0",
  },
  tabsRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
  },
  tabBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 13,
    borderBottomWidth: 2.5,
    borderBottomColor: "transparent",
  },
  tabBtnActive: {
    borderBottomColor: "#0F172A",
  },
  tabText: {
    fontSize: 13.5,
    fontWeight: "600",
    color: "#64748B",
  },
  tabTextActive: {
    fontWeight: "800",
    color: "#0F172A",
  },
  emptyBox: {
    alignItems: "center",
    paddingVertical: 48,
    paddingHorizontal: spacing.xl,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15.5,
    fontWeight: "700",
    color: "#0F172A",
  },
  emptyDesc: {
    fontSize: 13.5,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 20,
  },
  itinList: {
    padding: spacing.md,
    gap: 12,
  },
  itinCard: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  itinHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  itinBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#E0F2FE",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  itinBadgeText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#0369A1",
  },
  itinUsePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FFF7ED",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  itinUseText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#EA580C",
  },
  itinTitle: {
    fontSize: 15.5,
    fontWeight: "800",
    color: "#0F172A",
  },
  itinMeta: {
    fontSize: 12.5,
    color: "#475569",
    lineHeight: 18,
  },
  cloneBtn: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: colors.brandPrimary,
    paddingVertical: 11,
    borderRadius: 12,
  },
  cloneBtnText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
