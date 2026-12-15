import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Compass,
  Heart,
  Home,
  ImagePlus,
  LogIn,
  PlusSquare,
  Search,
  ShieldAlert,
  User,
  X,
} from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import FloatingToast from "../../../components/common/FloatingToast";
import { useAuth } from "../../../hooks/useAuth";
import { echo } from "../../../lib/echo";
import { mobileQueryKeys } from "../../../lib/queryClient";
import { colors, radius, spacing } from "../../../theme/tokens";
import socialService from "../services/socialService";
import tripPlannerApi from "../../trip-planner/services/tripPlannerApi";
import SocialAvatar from "../components/SocialAvatar";
import SocialOnboardingView from "../components/SocialOnboardingView";
import SocialPostCard from "../components/SocialPostCard";
import { SocialFeedSkeleton } from "../components/SocialSkeletons";
import CreatePostBottomSheet from "../components/CreatePostBottomSheet";
import CommentsBottomSheet from "../components/CommentsBottomSheet";
import EditProfileBottomSheet from "../components/EditProfileBottomSheet";
import ReportContentModal from "../components/ReportContentModal";
import SocialSearchTab from "../components/SocialSearchTab";
import SocialActivityTab from "../components/SocialActivityTab";
import SocialProfileTab from "../components/SocialProfileTab";

/**
 * Màn hình Mạng xã hội / Cộng đồng Du lịch độc lập (Threads / Instagram Vibe).
 * - Hoàn toàn tách biệt với màn hình Đặt chỗ (Booking): có Header riêng & Footer 5 tab riêng.
 * - Header: Nút Back bên trái để thoát khỏi MXH + Logo "Social Travel Booking" chính giữa.
 * - Nếu người dùng chưa khởi tạo tài khoản MXH (social_profiles) thì hiển thị màn hình khởi tạo nhanh.
 * - Footer 5 tab: Trang chủ, Tìm kiếm, Tạo bài đăng (+), Hoạt động, Cá nhân.
 */
export default function SocialAppScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { isAuthenticated, user, updateUser } = useAuth();

  // Trạng thái hồ sơ MXH
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [socialProfile, setSocialProfile] = useState(null);
  const [suggestions, setSuggestions] = useState(null);
  const [isSubmittingOnboarding, setIsSubmittingOnboarding] = useState(false);

  // Điều hướng 4 màn hình chính + 1 nút Tạo bài đăng trên Footer
  const [activeTab, setActiveTab] = useState("home"); // "home" | "search" | "activity" | "profile"
  const [searchSeed, setSearchSeed] = useState("");
  const [unreadActivity, setUnreadActivity] = useState(0);
  const [liveNotificationToast, setLiveNotificationToast] = useState(null);
  const [profileRefreshKey, setProfileRefreshKey] = useState(0);

  // Bảng tin Trang chủ (Cursor Pagination + TanStack useInfiniteQuery)
  const [feedMode, setFeedMode] = useState("for_you"); // "for_you" | "following"
  const [isRefreshingFeed, setIsRefreshingFeed] = useState(false);

  // Bài đăng đang gửi (optimistic "Đang đăng...") & thông báo từ chối kiểm duyệt AI
  const [pendingPosts, setPendingPosts] = useState([]);
  const [moderationBanner, setModerationBanner] = useState("");

  // BottomSheets
  const [composeVisible, setComposeVisible] = useState(false);
  const [activeCommentPost, setActiveCommentPost] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [editProfileVisible, setEditProfileVisible] = useState(false);

  const isSocialReady = Boolean(isAuthenticated && socialProfile);

  const feedQuery = useInfiniteQuery({
    queryKey: mobileQueryKeys.socialFeed(feedMode),
    queryFn: ({ pageParam }) =>
      socialService.getPosts({
        tab: feedMode,
        perPage: 15,
        pagination: "cursor",
        cursor: pageParam || null,
      }),
    initialPageParam: null,
    getNextPageParam: (lastPage) =>
      lastPage?.meta?.has_more && lastPage?.meta?.next_cursor
        ? lastPage.meta.next_cursor
        : undefined,
    enabled: isSocialReady,
    staleTime: 30 * 1000,
  });

  const posts = useMemo(() => {
    const pages = feedQuery.data?.pages || [];
    const seen = new Set();
    const flattened = [];
    for (const pending of pendingPosts) {
      if (!seen.has(pending.id)) {
        seen.add(pending.id);
        flattened.push(pending);
      }
    }
    for (const page of pages) {
      for (const item of page?.items || []) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          flattened.push(item);
        }
      }
    }
    return flattened;
  }, [feedQuery.data, pendingPosts]);

  const isLoadingFeed = feedQuery.isPending;

  const updateCachedFeedPosts = useCallback(
    (updater) => {
      queryClient.setQueriesData({ queryKey: ["mobile", "social", "feed"] }, (oldData) => {
        if (!oldData?.pages) return oldData;
        return {
          ...oldData,
          pages: oldData.pages.map((page) => ({
            ...page,
            items: updater(page.items || []),
          })),
        };
      });
    },
    [queryClient],
  );

  const loadUnreadActivityCount = useCallback(async () => {
    try {
      const res = await socialService.getActivity({ pagination: "cursor", perPage: 1 });
      setUnreadActivity(res.unreadCount);
    } catch {
      // Bỏ qua
    }
  }, []);

  const bootstrapSocial = useCallback(async () => {
    if (!isAuthenticated) {
      setSocialProfile(null);
      setIsLoadingProfile(false);
      return;
    }

    setIsLoadingProfile(true);
    try {
      const me = await socialService.getMyProfile();
      setSuggestions(me.suggestions || null);
      if (me.is_initialized && me.profile) {
        setSocialProfile(me.profile);
        loadUnreadActivityCount();
      } else {
        setSocialProfile(null);
      }
    } catch {
      setSocialProfile(null);
    } finally {
      setIsLoadingProfile(false);
    }
  }, [isAuthenticated, loadUnreadActivityCount]);

  useEffect(() => {
    bootstrapSocial();
  }, [bootstrapSocial]);

  // Lắng nghe thông báo mạng xã hội realtime trên kênh riêng tư `private-user.{userId}`
  useEffect(() => {
    if (!isAuthenticated || !user?.id || !socialProfile) return undefined;

    const channel = echo.private(`user.${user.id}`);
    let toastTimer = null;

    const handleSocialNotification = (payload) => {
      if (!payload?.id) return;

      if (typeof payload.unread_count === "number") {
        setUnreadActivity(payload.unread_count);
      } else {
        setUnreadActivity((prev) => prev + 1);
      }

      // Chèn trực tiếp thông báo mới lên đầu cache danh sách Hoạt động
      queryClient.setQueryData(mobileQueryKeys.socialActivity(), (oldData) => {
        if (!oldData?.pages?.length) return oldData;
        const [firstPage, ...rest] = oldData.pages;
        const existingItems = firstPage.items || [];
        if (existingItems.some((item) => item.id === payload.id)) {
          return oldData;
        }
        return {
          ...oldData,
          pages: [
            {
              ...firstPage,
              unreadCount: payload.unread_count ?? (firstPage.unreadCount || 0) + 1,
              items: [payload, ...existingItems],
            },
            ...rest,
          ],
        };
      });

      const actorName = payload.actor?.display_name || "Thành viên";
      setLiveNotificationToast({
        title: actorName,
        message: payload.action_text || "vừa tương tác với bài viết của bạn",
      });
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => setLiveNotificationToast(null), 4500);
    };

    channel.listen(".social.notification.created", handleSocialNotification);

    return () => {
      if (toastTimer) clearTimeout(toastTimer);
      channel.stopListening(".social.notification.created", handleSocialNotification);
    };
  }, [isAuthenticated, user?.id, socialProfile, queryClient]);

  const handleRefreshFeed = useCallback(async () => {
    setIsRefreshingFeed(true);
    try {
      await Promise.all([feedQuery.refetch(), loadUnreadActivityCount()]);
    } finally {
      setIsRefreshingFeed(false);
    }
  }, [feedQuery, loadUnreadActivityCount]);

  const handleLoadMoreFeed = useCallback(() => {
    if (feedQuery.hasNextPage && !feedQuery.isFetchingNextPage) {
      feedQuery.fetchNextPage();
    }
  }, [feedQuery]);

  const handleOnboardingSubmit = async (payload) => {
    setIsSubmittingOnboarding(true);
    try {
      const res = await socialService.setupProfile(payload);
      const createdProfile = res?.data?.profile || null;
      if (createdProfile) {
        setSocialProfile(createdProfile);
        updateUser({ social_active: true });
        loadUnreadActivityCount();
        return { success: true };
      }
      return { error: "Không thể khởi tạo hồ sơ mạng xã hội." };
    } catch (err) {
      const firstFieldErr = err?.errors ? Object.values(err.errors).flat().find(Boolean) : null;
      return { error: firstFieldErr || err?.message || "Vui lòng kiểm tra lại thông tin." };
    } finally {
      setIsSubmittingOnboarding(false);
    }
  };

  const handleDismissOptimisticPost = useCallback((tempId) => {
    setPendingPosts((prev) => prev.filter((p) => p.id !== tempId));
  }, []);

  /**
   * Luồng đăng bài lạc quan ("Đang đăng..."):
   * 1. Hiện bài viết tạm ở đầu bảng tin với nhãn "Đang tải ảnh lên..." / "Đang đăng bài viết..."
   * 2. Tải ảnh song song (không giới hạn số ảnh) -> Gửi API để AI kiểm duyệt ngầm
   * 3. Nếu hợp lệ -> thay thế bằng bài viết chính thức; Nếu bị AI từ chối -> gỡ bài tạm & hiện thông báo
   */
  const handleCreatePost = async (draft) => {
    const tempId = `pending-post-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const photos = Array.isArray(draft?.photos) ? draft.photos : [];
    const initialLabel =
      photos.length > 0 ? `Đang tải ảnh lên (0/${photos.length})...` : "Đang đăng bài viết...";

    const optimisticPost = {
      id: tempId,
      content: draft?.content || "",
      location_name: draft?.location_name || null,
      service: draft?.service || null,
      visibility: draft?.visibility || "public",
      tags: (draft?.tags || []).map((name, idx) => ({ id: `t-${idx}`, name, display_name: name })),
      media: photos.map((photo, idx) => ({
        id: `m-${idx}`,
        url: photo.uri,
        width: photo.width,
        height: photo.height,
      })),
      created_at: new Date().toISOString(),
      is_owner: true,
      is_liked: false,
      is_saved: false,
      likes_count: 0,
      comments_count: 0,
      _optimisticStatus: "posting",
      _optimisticLabel: initialLabel,
      author: {
        id: socialProfile?.user_id || user?.id,
        display_name: socialProfile?.display_name || "Bạn",
        username: socialProfile?.username || "traveler",
        avatar_url: socialProfile?.avatar_url || null,
        is_verified: Boolean(socialProfile?.is_verified),
      },
    };

    setModerationBanner("");
    setActiveTab("home");
    setPendingPosts((prev) => [optimisticPost, ...prev]);

    try {
      let uploadedUrls = [];
      if (photos.length > 0) {
        uploadedUrls = await socialService.uploadPostImages(photos, ({ completed, total }) => {
          setPendingPosts((prev) =>
            prev.map((item) =>
              item.id === tempId
                ? {
                    ...item,
                    _optimisticLabel:
                      completed < total
                        ? `Đang tải ảnh lên (${completed}/${total})...`
                        : "Đang đăng bài viết...",
                  }
                : item,
            ),
          );
        });

        if (uploadedUrls.length === 0) {
          throw new Error("Không thể tải hình ảnh lên máy chủ. Vui lòng thử lại.");
        }
      }

      setPendingPosts((prev) =>
        prev.map((item) =>
          item.id === tempId ? { ...item, _optimisticLabel: "Đang đăng bài viết..." } : item,
        ),
      );

      const res = await socialService.createPost({
        content: draft?.content || "",
        location_name: draft?.location_name,
        service_id: draft?.service_id,
        visibility: draft?.visibility || "public",
        tags: draft?.tags || [],
        media_urls: uploadedUrls,
      });

      const created = res?.data;
      const isRejected = created?.moderation?.status === "rejected";

      if (isRejected) {
        setPendingPosts((prev) => prev.filter((item) => item.id !== tempId));
        const rejectMsg =
          created?.moderation?.message ||
          "Bài viết không thể hiển thị do không phù hợp với tiêu chuẩn cộng đồng.";
        setModerationBanner(rejectMsg);
        return { rejected: true };
      }

      if (created) {
        setPendingPosts((prev) => prev.filter((item) => item.id !== tempId));
        queryClient.setQueriesData({ queryKey: ["mobile", "social", "feed"] }, (oldData) => {
          if (!oldData?.pages?.length) return oldData;
          const [firstPage, ...rest] = oldData.pages;
          const existing = (firstPage.items || []).filter((p) => p.id !== created.id);
          return {
            ...oldData,
            pages: [{ ...firstPage, items: [created, ...existing] }, ...rest],
          };
        });
        setSocialProfile((prev) =>
          prev ? { ...prev, posts_count: (prev.posts_count || 0) + 1 } : prev,
        );
        setProfileRefreshKey((k) => k + 1);
        return { success: true };
      }

      throw new Error("Không thể đăng bài viết lúc này.");
    } catch (err) {
      setPendingPosts((prev) =>
        prev.map((item) =>
          item.id === tempId
            ? {
                ...item,
                _optimisticStatus: "failed",
                _optimisticError: err?.message || "Đăng bài thất bại, vui lòng thử lại.",
              }
            : item,
        ),
      );
      return { error: err?.message || "Đăng bài thất bại." };
    }
  };

  // Optimistic UI 0ms cho Thả tim (tự động rollback nếu API lỗi)
  const likeMutation = useMutation({
    mutationFn: (postId) => socialService.toggleLike(postId),
    onMutate: async (postId) => {
      await queryClient.cancelQueries({ queryKey: ["mobile", "social", "feed"] });
      const previousFeeds = queryClient.getQueriesData({ queryKey: ["mobile", "social", "feed"] });

      updateCachedFeedPosts((items) =>
        items.map((p) => {
          if (p.id !== postId) return p;
          const nextLiked = !p.is_liked;
          const nextCount = Math.max(0, Number(p.likes_count || 0) + (nextLiked ? 1 : -1));
          return { ...p, is_liked: nextLiked, likes_count: nextCount };
        }),
      );

      return { previousFeeds };
    },
    onError: (_err, _postId, context) => {
      context?.previousFeeds?.forEach(([key, data]) => {
        queryClient.setQueryData(key, data);
      });
    },
    onSuccess: (res, postId) => {
      if (!res) return;
      updateCachedFeedPosts((items) =>
        items.map((p) =>
          p.id === postId ? { ...p, is_liked: res.is_liked, likes_count: res.likes_count } : p,
        ),
      );
    },
  });

  // Optimistic UI 0ms cho Lưu bài viết (tự động rollback nếu API lỗi)
  const saveMutation = useMutation({
    mutationFn: (postId) => socialService.toggleSave(postId),
    onMutate: async (postId) => {
      await queryClient.cancelQueries({ queryKey: ["mobile", "social", "feed"] });
      const previousFeeds = queryClient.getQueriesData({ queryKey: ["mobile", "social", "feed"] });

      updateCachedFeedPosts((items) =>
        items.map((p) => (p.id === postId ? { ...p, is_saved: !p.is_saved } : p)),
      );

      return { previousFeeds };
    },
    onError: (_err, _postId, context) => {
      context?.previousFeeds?.forEach(([key, data]) => {
        queryClient.setQueryData(key, data);
      });
    },
    onSuccess: (res, postId) => {
      if (!res) return;
      updateCachedFeedPosts((items) =>
        items.map((p) => (p.id === postId ? { ...p, is_saved: res.is_saved } : p)),
      );
      setProfileRefreshKey((k) => k + 1);
    },
  });

  // Optimistic UI 0ms cho Theo dõi tác giả (tự động rollback nếu API lỗi)
  const followMutation = useMutation({
    mutationFn: (targetUserId) => socialService.toggleFollow(targetUserId),
    onMutate: async (targetUserId) => {
      await queryClient.cancelQueries({ queryKey: ["mobile", "social", "feed"] });
      const previousFeeds = queryClient.getQueriesData({ queryKey: ["mobile", "social", "feed"] });
      const previousProfile = socialProfile;

      let wasFollowing = false;
      for (const [, data] of previousFeeds) {
        const hit = data?.pages
          ?.flatMap((pg) => pg.items || [])
          .find((p) => p.author?.id === targetUserId);
        if (hit) {
          wasFollowing = Boolean(hit.is_following_author);
          break;
        }
      }

      const nextFollowing = !wasFollowing;
      updateCachedFeedPosts((items) =>
        items.map((p) =>
          p.author?.id === targetUserId ? { ...p, is_following_author: nextFollowing } : p,
        ),
      );
      setSocialProfile((prev) =>
        prev
          ? {
              ...prev,
              following_count: Math.max(
                0,
                Number(prev.following_count || 0) + (nextFollowing ? 1 : -1),
              ),
            }
          : prev,
      );

      return { previousFeeds, previousProfile };
    },
    onError: (_err, _targetUserId, context) => {
      context?.previousFeeds?.forEach(([key, data]) => {
        queryClient.setQueryData(key, data);
      });
      if (context?.previousProfile) {
        setSocialProfile(context.previousProfile);
      }
    },
    onSuccess: (res, targetUserId) => {
      if (!res) return;
      updateCachedFeedPosts((items) =>
        items.map((p) =>
          p.author?.id === targetUserId ? { ...p, is_following_author: res.is_following } : p,
        ),
      );
      setSocialProfile((prev) =>
        prev ? { ...prev, following_count: res.viewer_following_count } : prev,
      );
    },
  });

  const handleToggleLike = useCallback(
    async (postId) => {
      try {
        return await likeMutation.mutateAsync(postId);
      } catch {
        return null;
      }
    },
    [likeMutation],
  );

  const handleToggleSave = useCallback(
    async (postId) => {
      try {
        return await saveMutation.mutateAsync(postId);
      } catch {
        return null;
      }
    },
    [saveMutation],
  );

  const handleToggleFollow = useCallback(
    async (targetUserId) => {
      if (!targetUserId) return;
      try {
        await followMutation.mutateAsync(targetUserId);
      } catch {
        // Đã tự rollback trong onError
      }
    },
    [followMutation],
  );

  const handleDeletePost = useCallback(
    async (postId) => {
      try {
        await socialService.deletePost(postId);
        updateCachedFeedPosts((items) => items.filter((p) => p.id !== postId));
        setSocialProfile((prev) =>
          prev ? { ...prev, posts_count: Math.max(0, (prev.posts_count || 1) - 1) } : prev,
        );
        setProfileRefreshKey((k) => k + 1);
      } catch (err) {
        Alert.alert("Lỗi", err?.message || "Không thể xóa bài viết.");
      }
    },
    [updateCachedFeedPosts],
  );

  const handleCommentAdded = useCallback(
    (postId, nextCount) => {
      updateCachedFeedPosts((items) =>
        items.map((p) => (p.id === postId ? { ...p, comments_count: nextCount } : p)),
      );
    },
    [updateCachedFeedPosts],
  );

  const handlePressTag = useCallback((tagName) => {
    setSearchSeed(tagName);
    setActiveTab("search");
  }, []);

  const handlePressService = useCallback(
    (service) => {
      if (!service?.id) return;
      navigation.navigate("Detail", { serviceId: service.id, tour: service });
    },
    [navigation],
  );

  const handleCloneItinerary = useCallback(
    async (sharedItinerary) => {
      if (!sharedItinerary?.id) return;
      try {
        const res = await tripPlannerApi.cloneItinerary(sharedItinerary.id, {});
        if (res?.data?.id) {
          navigation.navigate("TripDetail", {
            itineraryId: res.data.id,
            initialItinerary: res.data,
          });
        }
      } catch (err) {
        Alert.alert(
          "Không thể sao chép lịch trình",
          err?.message || "Vui lòng đăng nhập hoặc thử lại sau.",
        );
      }
    },
    [navigation],
  );

  const handleOpenComments = useCallback((post) => {
    setActiveCommentPost(post);
  }, []);

  const handlePressAuthor = useCallback(
    (authorId) => {
      if (!authorId) return;
      if (user?.id && Number(authorId) === Number(user.id)) {
        setActiveTab("profile");
        return;
      }
      navigation.navigate("SocialUserProfile", { userId: authorId });
    },
    [navigation, user?.id],
  );

  const handleReportPost = useCallback((post) => {
    if (!post?.id) return;
    setReportTarget({
      type: "post",
      id: post.id,
      excerpt: post.content,
      authorName: post.author?.display_name,
    });
  }, []);

  const handleReportComment = useCallback((comment) => {
    if (!comment?.id) return;
    setActiveCommentPost(null);
    setTimeout(() => {
      setReportTarget({
        type: "comment",
        id: comment.id,
        excerpt: comment.content,
        authorName: comment.author?.display_name,
      });
    }, 220);
  }, []);

  const handleBackToBooking = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate("TouristMainTabs");
    }
  };

  const renderHomeFeedHeader = () => (
    <View>
      {/* Thanh khởi tạo bài viết nhanh: Ảnh đại diện + Tên + "Có gì mới?" */}
      <Pressable
        onPress={() => setComposeVisible(true)}
        style={({ pressed }) => [styles.whatsNewBar, pressed && styles.whatsNewBarPressed]}
        accessibilityRole="button"
        accessibilityLabel="Tạo bài đăng mới"
      >
        <SocialAvatar
          uri={socialProfile?.avatar_url}
          name={socialProfile?.display_name || "Bạn"}
          size={42}
        />
        <View style={styles.whatsNewTextCol}>
          <AppText style={styles.whatsNewName} numberOfLines={1}>
            {socialProfile?.display_name || "Du khách"}
          </AppText>
          <AppText style={styles.whatsNewPrompt}>Có gì mới? Chia sẻ chuyến đi...</AppText>
        </View>
        <View style={styles.whatsNewRight}>
          <ImagePlus size={18} color="#64748B" />
          <View style={styles.whatsNewPill}>
            <AppText style={styles.whatsNewPillText}>Đăng</AppText>
          </View>
        </View>
      </Pressable>

      {/* Chuyển đổi bảng tin: Dành cho bạn / Đang theo dõi */}
      <View style={styles.feedTabs}>
        <Pressable
          onPress={() => setFeedMode("for_you")}
          style={[styles.feedTabBtn, feedMode === "for_you" && styles.feedTabBtnActive]}
        >
          <AppText style={[styles.feedTabText, feedMode === "for_you" && styles.feedTabTextActive]}>
            Dành cho bạn
          </AppText>
        </Pressable>

        <Pressable
          onPress={() => setFeedMode("following")}
          style={[styles.feedTabBtn, feedMode === "following" && styles.feedTabBtnActive]}
        >
          <AppText
            style={[styles.feedTabText, feedMode === "following" && styles.feedTabTextActive]}
          >
            Đang theo dõi
          </AppText>
        </Pressable>
      </View>

      {/* Banner thông báo khi bài viết bị hệ thống kiểm duyệt AI từ chối */}
      {moderationBanner ? (
        <View style={styles.moderationAlertBanner}>
          <ShieldAlert size={18} color="#B45309" />
          <View style={styles.moderationAlertBody}>
            <AppText style={styles.moderationAlertTitle}>Bài viết chưa được hiển thị</AppText>
            <AppText style={styles.moderationAlertText}>{moderationBanner}</AppText>
          </View>
          <Pressable
            onPress={() => setModerationBanner("")}
            hitSlop={10}
            style={styles.moderationAlertClose}
          >
            <X size={16} color="#92400E" />
          </Pressable>
        </View>
      ) : null}
    </View>
  );

  const renderPostItem = useCallback(
    ({ item }) => (
      <SocialPostCard
        post={item}
        onToggleLike={handleToggleLike}
        onToggleSave={handleToggleSave}
        onOpenComments={handleOpenComments}
        onToggleFollow={handleToggleFollow}
        onDeletePost={handleDeletePost}
        onPressTag={handlePressTag}
        onPressService={handlePressService}
        onCloneItinerary={handleCloneItinerary}
        onDismissOptimistic={handleDismissOptimisticPost}
        onPressAuthor={handlePressAuthor}
        onReportPost={handleReportPost}
      />
    ),
    [
      handleToggleLike,
      handleToggleSave,
      handleOpenComments,
      handleToggleFollow,
      handleDeletePost,
      handlePressTag,
      handlePressService,
      handleCloneItinerary,
      handleDismissOptimisticPost,
      handlePressAuthor,
      handleReportPost,
    ],
  );

  const renderBody = () => {
    // 1. Chưa đăng nhập ứng dụng Booking
    if (!isAuthenticated) {
      return (
        <View style={styles.gateContainer}>
          <View style={styles.gateIconWrap}>
            <Compass size={32} color={colors.brandPrimary} />
          </View>
          <AppText style={styles.gateTitle}>Cộng đồng Social Travel Booking</AppText>
          <AppText style={styles.gateSubtitle}>
            Đăng nhập để khởi tạo tài khoản mạng xã hội, chia sẻ hành trình du lịch và kết nối cùng
            cộng đồng đam mê xê dịch.
          </AppText>
          <Pressable
            onPress={() => navigation.navigate("Auth", { initialMode: "login" })}
            style={styles.gatePrimaryBtn}
          >
            <LogIn size={18} color="#FFFFFF" />
            <AppText style={styles.gatePrimaryBtnText}>Đăng nhập ngay</AppText>
          </Pressable>
        </View>
      );
    }

    // 2. Đang kiểm tra trạng thái social_profiles
    if (isLoadingProfile) {
      return <SocialFeedSkeleton count={3} />;
    }

    // 3. Chưa khởi tạo tài khoản MXH -> Hiện màn hình khởi tạo
    if (!socialProfile) {
      return (
        <SocialOnboardingView
          suggestions={suggestions}
          onSubmit={handleOnboardingSubmit}
          isSubmitting={isSubmittingOnboarding}
        />
      );
    }

    // 4. Đã khởi tạo -> Hiển thị nội dung theo tab Footer
    if (activeTab === "search") {
      return (
        <SocialSearchTab
          initialQuery={searchSeed}
          onToggleLike={handleToggleLike}
          onToggleSave={handleToggleSave}
          onOpenComments={(post) => setActiveCommentPost(post)}
          onDeletePost={handleDeletePost}
          onPressService={handlePressService}
          onPressAuthor={handlePressAuthor}
          onReportPost={handleReportPost}
          onCloneItinerary={handleCloneItinerary}
          onFollowChanged={(res) => {
            if (typeof res?.viewer_following_count === "number") {
              setSocialProfile((prev) =>
                prev ? { ...prev, following_count: res.viewer_following_count } : prev,
              );
            }
          }}
        />
      );
    }

    if (activeTab === "activity") {
      return (
        <SocialActivityTab
          onUnreadCountChange={setUnreadActivity}
          onPressAuthor={handlePressAuthor}
        />
      );
    }

    if (activeTab === "profile") {
      return (
        <SocialProfileTab
          profile={socialProfile}
          onOpenEditProfile={() => setEditProfileVisible(true)}
          onOpenCompose={() => setComposeVisible(true)}
          onToggleLike={handleToggleLike}
          onToggleSave={handleToggleSave}
          onOpenComments={(post) => setActiveCommentPost(post)}
          onDeletePost={handleDeletePost}
          onPressService={handlePressService}
          refreshTrigger={profileRefreshKey}
        />
      );
    }

    // Mặc định: Tab Trang chủ (Home Feed)
    return (
      <FlatList
        data={posts}
        keyExtractor={(item) => String(item.id)}
        ListHeaderComponent={renderHomeFeedHeader}
        contentContainerStyle={styles.feedListContent}
        showsVerticalScrollIndicator={false}
        windowSize={7}
        maxToRenderPerBatch={8}
        initialNumToRender={6}
        removeClippedSubviews={true}
        onEndReached={handleLoadMoreFeed}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl refreshing={isRefreshingFeed} onRefresh={handleRefreshFeed} />
        }
        renderItem={renderPostItem}
        ListFooterComponent={
          feedQuery.isFetchingNextPage ? (
            <View style={styles.feedLoader}>
              <ActivityIndicator color="#0F172A" />
            </View>
          ) : null
        }
        ListEmptyComponent={
          isLoadingFeed ? (
            <SocialFeedSkeleton count={3} />
          ) : (
            <View style={styles.emptyFeedBox}>
              <AppText style={styles.emptyFeedTitle}>
                {feedMode === "following"
                  ? "Chưa có bài viết từ người bạn theo dõi"
                  : "Bảng tin đang trống"}
              </AppText>
              <AppText style={styles.emptyFeedDesc}>
                {feedMode === "following"
                  ? "Hãy ghé mục Tìm kiếm để theo dõi thêm những du khách thú vị nhé!"
                  : "Hãy là người đầu tiên chia sẻ trải nghiệm du lịch hôm nay!"}
              </AppText>
              <Pressable onPress={() => setComposeVisible(true)} style={styles.emptyCta}>
                <AppText style={styles.emptyCtaText}>Tạo bài viết đầu tiên</AppText>
              </Pressable>
            </View>
          )
        }
      />
    );
  };

  return (
    <View style={styles.screenRoot}>
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <StatusBar style="dark" />

        {/* Header riêng của Mạng xã hội: Nút Back bên trái + Logo Social Travel Booking chính giữa */}
        <View style={styles.header}>
          <Pressable
            onPress={handleBackToBooking}
            style={({ pressed }) => [styles.backBtn, pressed && styles.backBtnPressed]}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Thoát mạng xã hội"
          >
            <ArrowLeft size={21} color="#0F172A" />
          </Pressable>

          <View style={styles.brandCenter}>
            <AppText style={styles.brandLogo} numberOfLines={1}>
              Social Travel Booking
            </AppText>
          </View>

          {/* Khoảng đệm cân bằng bên phải để Logo luôn chính giữa tuyệt đối */}
          <View style={styles.headerRightSpacer} />
        </View>

        {/* Nội dung chính */}
        <View style={styles.bodyWrap}>{renderBody()}</View>

        {/* Footer 5 tab riêng biệt của Mạng xã hội (chỉ hiển thị sau khi khởi tạo tài khoản MXH) */}
        {isAuthenticated && socialProfile ? (
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
            <Pressable
              onPress={() => setActiveTab("home")}
              style={styles.footerTab}
              accessibilityLabel="Trang chủ"
            >
              <Home
                size={22}
                strokeWidth={activeTab === "home" ? 2.4 : 1.8}
                color={activeTab === "home" ? "#0F172A" : "#94A3B8"}
              />
              <AppText
                style={[styles.footerLabel, activeTab === "home" && styles.footerLabelActive]}
              >
                Trang chủ
              </AppText>
            </Pressable>

            <Pressable
              onPress={() => setActiveTab("search")}
              style={styles.footerTab}
              accessibilityLabel="Tìm kiếm"
            >
              <Search
                size={22}
                strokeWidth={activeTab === "search" ? 2.4 : 1.8}
                color={activeTab === "search" ? "#0F172A" : "#94A3B8"}
              />
              <AppText
                style={[styles.footerLabel, activeTab === "search" && styles.footerLabelActive]}
              >
                Tìm kiếm
              </AppText>
            </Pressable>

            <Pressable
              onPress={() => setComposeVisible(true)}
              style={styles.footerTab}
              accessibilityLabel="Tạo bài đăng"
            >
              <View style={styles.composeIconPill}>
                <PlusSquare size={22} strokeWidth={2.2} color="#0F172A" />
              </View>
              <AppText style={styles.footerLabel}>Đăng bài</AppText>
            </Pressable>

            <Pressable
              onPress={() => setActiveTab("activity")}
              style={styles.footerTab}
              accessibilityLabel="Hoạt động"
            >
              <View style={styles.iconBadgeWrap}>
                <Heart
                  size={22}
                  strokeWidth={activeTab === "activity" ? 2.4 : 1.8}
                  color={activeTab === "activity" ? "#0F172A" : "#94A3B8"}
                  fill={activeTab === "activity" ? "#0F172A" : "transparent"}
                />
                {unreadActivity > 0 ? <View style={styles.unreadDot} /> : null}
              </View>
              <AppText
                style={[styles.footerLabel, activeTab === "activity" && styles.footerLabelActive]}
              >
                Hoạt động
              </AppText>
            </Pressable>

            <Pressable
              onPress={() => setActiveTab("profile")}
              style={styles.footerTab}
              accessibilityLabel="Cá nhân"
            >
              <User
                size={22}
                strokeWidth={activeTab === "profile" ? 2.4 : 1.8}
                color={activeTab === "profile" ? "#0F172A" : "#94A3B8"}
              />
              <AppText
                style={[styles.footerLabel, activeTab === "profile" && styles.footerLabelActive]}
              >
                Cá nhân
              </AppText>
            </Pressable>
          </View>
        ) : null}
      </SafeAreaView>

      {/* Thông báo nổi Social realtime */}
      <FloatingToast
        visible={Boolean(liveNotificationToast)}
        tone="info"
        title={liveNotificationToast?.title || ""}
        message={liveNotificationToast?.message || ""}
        onPress={() => {
          setLiveNotificationToast(null);
          setActiveTab("activity");
        }}
        onClose={() => setLiveNotificationToast(null)}
      />

      {/* BottomSheet Tạo bài đăng mới */}
      <CreatePostBottomSheet
        visible={composeVisible}
        profile={socialProfile}
        onClose={() => setComposeVisible(false)}
        onSubmit={handleCreatePost}
      />

      {/* BottomSheet Bình luận */}
      <CommentsBottomSheet
        visible={Boolean(activeCommentPost)}
        post={activeCommentPost}
        myProfile={socialProfile}
        onClose={() => setActiveCommentPost(null)}
        onCommentAdded={handleCommentAdded}
        onPressAuthor={handlePressAuthor}
        onReportComment={handleReportComment}
      />

      {/* BottomSheet Báo cáo bài viết / bình luận vi phạm */}
      <ReportContentModal
        visible={Boolean(reportTarget)}
        target={reportTarget}
        onClose={() => setReportTarget(null)}
      />

      {/* BottomSheet Chỉnh sửa hồ sơ MXH */}
      <EditProfileBottomSheet
        visible={editProfileVisible}
        profile={socialProfile}
        onClose={() => setEditProfileVisible(false)}
        onSaved={(updated) => setSocialProfile(updated)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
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
    backgroundColor: "#FFFFFF",
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
  },
  backBtnPressed: {
    backgroundColor: "#E2E8F0",
  },
  brandCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  brandLogo: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.4,
  },
  headerRightSpacer: {
    width: 38,
  },
  bodyWrap: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  whatsNewBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    backgroundColor: "#FFFFFF",
  },
  whatsNewBarPressed: {
    backgroundColor: "#F8FAFC",
  },
  whatsNewTextCol: {
    flex: 1,
    gap: 2,
  },
  whatsNewName: {
    fontSize: 14.5,
    fontWeight: "700",
    color: "#0F172A",
  },
  whatsNewPrompt: {
    fontSize: 14,
    color: "#94A3B8",
  },
  whatsNewRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  whatsNewPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: "#0F172A",
  },
  whatsNewPillText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  moderationAlertBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginHorizontal: spacing.md,
    marginTop: 12,
    marginBottom: 4,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
  },
  moderationAlertBody: {
    flex: 1,
    gap: 2,
  },
  moderationAlertTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#92400E",
  },
  moderationAlertText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: "#92400E",
  },
  moderationAlertClose: {
    padding: 2,
  },
  feedTabs: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  feedTabBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 11,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  feedTabBtnActive: {
    borderBottomColor: "#0F172A",
  },
  feedTabText: {
    fontSize: 13.5,
    fontWeight: "600",
    color: "#94A3B8",
  },
  feedTabTextActive: {
    color: "#0F172A",
    fontWeight: "800",
  },
  feedListContent: {
    paddingBottom: 24,
  },
  feedLoader: {
    paddingVertical: 48,
    alignItems: "center",
  },
  emptyFeedBox: {
    alignItems: "center",
    paddingHorizontal: spacing.xl,
    paddingVertical: 48,
    gap: 10,
  },
  emptyFeedTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    textAlign: "center",
  },
  emptyFeedDesc: {
    fontSize: 13.5,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 20,
  },
  emptyCta: {
    marginTop: 6,
    backgroundColor: "#0F172A",
    borderRadius: radius.full,
    paddingHorizontal: 20,
    paddingVertical: 11,
  },
  emptyCtaText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingTop: 8,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  footerTab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingVertical: 2,
  },
  composeIconPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: "#F1F5F9",
  },
  footerLabel: {
    fontSize: 10.5,
    fontWeight: "600",
    color: "#94A3B8",
  },
  footerLabelActive: {
    color: "#0F172A",
    fontWeight: "700",
  },
  iconBadgeWrap: {
    position: "relative",
  },
  unreadDot: {
    position: "absolute",
    top: -1,
    right: -3,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#E11D48",
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },
  centerLoader: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  loaderLabel: {
    fontSize: 13.5,
    color: "#64748B",
  },
  gateContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xl,
    gap: 14,
  },
  gateIconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "#F0F9FF",
    alignItems: "center",
    justifyContent: "center",
  },
  gateTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A",
    textAlign: "center",
  },
  gateSubtitle: {
    fontSize: 14,
    lineHeight: 21,
    color: "#64748B",
    textAlign: "center",
  },
  gatePrimaryBtn: {
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#0F172A",
    borderRadius: radius.full,
    paddingHorizontal: 26,
    paddingVertical: 13,
  },
  gatePrimaryBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
