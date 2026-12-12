import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import {
  Camera,
  Check,
  Compass,
  Globe,
  Hash,
  ImagePlus,
  Lock,
  MapPin,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { resolveMediaUrl } from "../../../lib/apiClient";
import { colors, radius, spacing } from "../../../theme/tokens";
import socialService from "../services/socialService";
import SnappyBottomSheet from "./SnappyBottomSheet";
import SocialAvatar from "./SocialAvatar";

const VISIBILITY_OPTIONS = [
  { key: "public", label: "Mọi người có thể xem", Icon: Globe },
  { key: "followers", label: "Chỉ người theo dõi", Icon: Users },
  { key: "private", label: "Chỉ mình tôi", Icon: Lock },
];

/**
 * BottomSheet soạn bài đăng trải nghiệm du lịch:
 * - Không giới hạn số lượng ảnh đính kèm (selectionLimit: 0)
 * - Giữ nguyên kích thước width/height tự nhiên để hiển thị mượt trên bảng tin ngay khi "Đang đăng..."
 * - Khi nhấn "Đăng", đóng BottomSheet tức thì và bàn giao bản nháp cho màn hình chính
 *   hiển thị trạng thái "Đang đăng..." trong lúc tải ảnh và AI kiểm duyệt ngầm.
 */
export default function CreatePostBottomSheet({ visible, profile, onClose, onSubmit }) {
  const [content, setContent] = useState("");
  const [selectedPhotos, setSelectedPhotos] = useState([]); // [{ uri, fileName, mimeType, width, height }]
  const [locationName, setLocationName] = useState("");
  const [locationQuery, setLocationQuery] = useState("");
  const [locations, setLocations] = useState([]);
  const [selectedService, setSelectedService] = useState(null);
  const [serviceQuery, setServiceQuery] = useState("");
  const [services, setServices] = useState([]);
  const [isSearchingServices, setIsSearchingServices] = useState(false);
  const [tagsText, setTagsText] = useState("");
  const [visibility, setVisibility] = useState("public");
  const [activePanel, setActivePanel] = useState(null); // "location" | "service" | "tags" | null
  const [errorText, setErrorText] = useState("");

  // Tải danh sách điểm đến gợi ý khi mở panel địa điểm
  useEffect(() => {
    if (!visible || activePanel !== "location" || locations.length > 0) return;
    let active = true;
    socialService
      .getLocations()
      .then((list) => {
        if (active) setLocations(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [visible, activePanel, locations.length]);

  // Tìm kiếm dịch vụ để gắn thẻ trải nghiệm
  useEffect(() => {
    if (!visible || activePanel !== "service") return undefined;
    let active = true;
    const timer = setTimeout(async () => {
      setIsSearchingServices(true);
      try {
        const list = await socialService.searchServices(serviceQuery);
        if (active) setServices(list);
      } catch {
        if (active) setServices([]);
      } finally {
        if (active) setIsSearchingServices(false);
      }
    }, 240);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [visible, activePanel, serviceQuery]);

  const filteredLocations = useMemo(() => {
    const q = locationQuery.trim().toLowerCase();
    if (!q) return locations.slice(0, 12);
    return locations
      .filter((loc) =>
        String(loc?.name || "")
          .toLowerCase()
          .includes(q),
      )
      .slice(0, 12);
  }, [locations, locationQuery]);

  const resetForm = () => {
    setContent("");
    setSelectedPhotos([]);
    setLocationName("");
    setLocationQuery("");
    setSelectedService(null);
    setServiceQuery("");
    setTagsText("");
    setVisibility("public");
    setActivePanel(null);
    setErrorText("");
  };

  const handleClose = () => {
    resetForm();
    onClose?.();
  };

  const handlePickFromLibrary = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          "Cần quyền thư viện ảnh",
          "Vui lòng cấp quyền truy cập thư viện ảnh để đính kèm ảnh vào bài đăng.",
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        selectionLimit: 0, // Không giới hạn số ảnh
        quality: 0.85,
      });

      if (result.canceled || !result.assets?.length) return;

      const added = result.assets.map((asset) => ({
        uri: asset.uri,
        fileName: asset.fileName,
        mimeType: asset.mimeType,
        width: asset.width,
        height: asset.height,
      }));
      setSelectedPhotos((prev) => [...prev, ...added]);
      setErrorText("");
    } catch {
      setErrorText("Không thể mở thư viện ảnh lúc này.");
    }
  };

  const handleTakePhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          "Cần quyền Camera",
          "Vui lòng cấp quyền sử dụng máy ảnh để chụp ảnh trực tiếp.",
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        quality: 0.85,
      });

      if (result.canceled || !result.assets?.length) return;

      const asset = result.assets[0];
      setSelectedPhotos((prev) => [
        ...prev,
        {
          uri: asset.uri,
          fileName: asset.fileName,
          mimeType: asset.mimeType,
          width: asset.width,
          height: asset.height,
        },
      ]);
      setErrorText("");
    } catch {
      setErrorText("Không thể mở máy ảnh trên thiết bị này.");
    }
  };

  const handleRemovePhoto = (index) => {
    setSelectedPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleCycleVisibility = () => {
    const idx = VISIBILITY_OPTIONS.findIndex((item) => item.key === visibility);
    const next = VISIBILITY_OPTIONS[(idx + 1) % VISIBILITY_OPTIONS.length];
    setVisibility(next.key);
  };

  const handleSelectLocation = (name) => {
    const clean = String(name || "").trim();
    if (!clean) return;
    setLocationName(clean);
    setLocationQuery("");
    setActivePanel(null);
  };

  const handlePublish = () => {
    const trimmed = content.trim();
    if (!trimmed && selectedPhotos.length === 0) {
      setErrorText("Hãy nhập nội dung chia sẻ hoặc chọn ít nhất 1 hình ảnh nhé!");
      return;
    }

    const parsedTags = tagsText
      .split(/[,\s]+/)
      .map((t) => t.replace(/^#+/, "").trim())
      .filter(Boolean);

    const draft = {
      content: trimmed,
      location_name: locationName.trim() || undefined,
      service: selectedService || null,
      service_id: selectedService?.id || undefined,
      visibility,
      tags: parsedTags,
      photos: [...selectedPhotos],
    };

    // Đóng sheet ngay lập tức để màn hình bảng tin hiện bài ở trạng thái "Đang đăng..."
    resetForm();
    onClose?.();
    onSubmit?.(draft);
  };

  const canPublish = content.trim().length > 0 || selectedPhotos.length > 0;
  const activeVisibility =
    VISIBILITY_OPTIONS.find((item) => item.key === visibility) || VISIBILITY_OPTIONS[0];
  const VisibilityIcon = activeVisibility.Icon;

  return (
    <SnappyBottomSheet visible={visible} onClose={handleClose} heightPercent={0.93}>
      {/* Thanh hành động trên cùng */}
      <View style={styles.topBar}>
        <Pressable
          onPress={handleClose}
          hitSlop={10}
          style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
        >
          <AppText style={styles.cancelText}>Hủy</AppText>
        </Pressable>
        <AppText style={styles.sheetTitle}>Bài đăng mới</AppText>
        <Pressable
          onPress={handlePublish}
          disabled={!canPublish}
          style={({ pressed }) => [
            styles.postBtn,
            !canPublish && styles.postBtnDisabled,
            pressed && canPublish && styles.pressed,
          ]}
        >
          <AppText style={styles.postBtnText}>Đăng</AppText>
        </Pressable>
      </View>

      <ScrollView
        style={styles.bodyScroll}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.composerRow}>
          <View style={styles.leftCol}>
            <SocialAvatar
              uri={profile?.avatar_url}
              name={profile?.display_name || "Bạn"}
              size={40}
            />
            <View style={styles.threadLine} />
          </View>

          <View style={styles.rightCol}>
            <View style={styles.authorHeader}>
              <AppText style={styles.authorName}>{profile?.display_name || "Du khách"}</AppText>
              {profile?.username ? (
                <AppText style={styles.authorHandle}>@{profile.username}</AppText>
              ) : null}
            </View>

            <TextInput
              value={content}
              onChangeText={(t) => {
                setContent(t);
                if (errorText) setErrorText("");
              }}
              placeholder="Có gì mới? Chia sẻ hành trình, ảnh đẹp và cảm nhận của bạn..."
              placeholderTextColor="#94A3B8"
              multiline
              maxLength={2000}
              style={styles.contentInput}
            />

            {/* Các chip đã gắn (Địa điểm / Dịch vụ) */}
            {locationName || selectedService ? (
              <View style={styles.selectedChipsRow}>
                {locationName ? (
                  <View style={styles.attachedLocationChip}>
                    <MapPin size={13} color="#0F172A" />
                    <AppText style={styles.attachedLocationText} numberOfLines={1}>
                      {locationName}
                    </AppText>
                    <Pressable onPress={() => setLocationName("")} hitSlop={8}>
                      <X size={13} color="#64748B" />
                    </Pressable>
                  </View>
                ) : null}

                {selectedService ? (
                  <View style={styles.attachedServiceChip}>
                    <Compass size={13} color={colors.brandPrimary} />
                    <AppText style={styles.attachedServiceText} numberOfLines={1}>
                      {selectedService.name}
                    </AppText>
                    <Pressable onPress={() => setSelectedService(null)} hitSlop={8}>
                      <X size={13} color={colors.brandPrimary} />
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Xem trước danh sách ảnh đã chọn (không giới hạn số lượng, tỉ lệ tự nhiên đồng nhất chiều cao) */}
            {selectedPhotos.length > 0 ? (
              <View style={styles.photoStripWrap}>
                <View style={styles.photoStripHeader}>
                  <AppText style={styles.photoCountLabel}>
                    Ảnh đính kèm ({selectedPhotos.length})
                  </AppText>
                  <Pressable onPress={() => setSelectedPhotos([])} hitSlop={8}>
                    <AppText style={styles.clearPhotosText}>Xóa tất cả</AppText>
                  </Pressable>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.mediaPreviewList}
                >
                  {selectedPhotos.map((photo, idx) => {
                    const ratio =
                      photo.width > 0 && photo.height > 0 ? photo.width / photo.height : 1;
                    const thumbWidth = Math.round(Math.max(108, Math.min(200, 144 * ratio)));
                    return (
                      <View
                        key={`${photo.uri}-${idx}`}
                        style={[styles.mediaThumbWrap, { width: thumbWidth }]}
                      >
                        <Image
                          source={{ uri: photo.uri }}
                          style={styles.mediaThumb}
                          resizeMode="cover"
                        />
                        <View style={styles.thumbIndexPill}>
                          <AppText style={styles.thumbIndexText}>{idx + 1}</AppText>
                        </View>
                        <Pressable
                          onPress={() => handleRemovePhoto(idx)}
                          style={styles.removeMediaBtn}
                          hitSlop={6}
                        >
                          <X size={13} color="#FFFFFF" />
                        </Pressable>
                      </View>
                    );
                  })}

                  <Pressable
                    onPress={handlePickFromLibrary}
                    style={({ pressed }) => [styles.addMoreTile, pressed && styles.pressed]}
                  >
                    <Plus size={22} color="#64748B" />
                    <AppText style={styles.addMoreText}>Thêm ảnh</AppText>
                  </Pressable>
                </ScrollView>
              </View>
            ) : null}

            {/* Thanh công cụ đính kèm nhanh */}
            <View style={styles.toolsRow}>
              <Pressable
                onPress={handlePickFromLibrary}
                style={({ pressed }) => [
                  styles.toolChip,
                  selectedPhotos.length > 0 && styles.toolChipActive,
                  pressed && styles.pressed,
                ]}
              >
                <ImagePlus
                  size={15}
                  color={selectedPhotos.length > 0 ? colors.brandPrimary : "#475569"}
                />
                <AppText
                  style={[styles.toolText, selectedPhotos.length > 0 && styles.toolTextActive]}
                >
                  Thư viện
                </AppText>
              </Pressable>

              <Pressable
                onPress={handleTakePhoto}
                style={({ pressed }) => [styles.toolChip, pressed && styles.pressed]}
              >
                <Camera size={15} color="#475569" />
                <AppText style={styles.toolText}>Chụp ảnh</AppText>
              </Pressable>

              <Pressable
                onPress={() => setActivePanel((prev) => (prev === "location" ? null : "location"))}
                style={({ pressed }) => [
                  styles.toolChip,
                  (activePanel === "location" || Boolean(locationName)) && styles.toolChipActive,
                  pressed && styles.pressed,
                ]}
              >
                <MapPin
                  size={15}
                  color={
                    activePanel === "location" || locationName ? colors.brandPrimary : "#475569"
                  }
                />
                <AppText
                  style={[
                    styles.toolText,
                    (activePanel === "location" || Boolean(locationName)) && styles.toolTextActive,
                  ]}
                >
                  Địa điểm
                </AppText>
              </Pressable>

              <Pressable
                onPress={() => setActivePanel((prev) => (prev === "service" ? null : "service"))}
                style={({ pressed }) => [
                  styles.toolChip,
                  (activePanel === "service" || Boolean(selectedService)) && styles.toolChipActive,
                  pressed && styles.pressed,
                ]}
              >
                <Compass
                  size={15}
                  color={
                    activePanel === "service" || selectedService ? colors.brandPrimary : "#475569"
                  }
                />
                <AppText
                  style={[
                    styles.toolText,
                    (activePanel === "service" || Boolean(selectedService)) &&
                      styles.toolTextActive,
                  ]}
                >
                  Dịch vụ
                </AppText>
              </Pressable>

              <Pressable
                onPress={() => setActivePanel((prev) => (prev === "tags" ? null : "tags"))}
                style={({ pressed }) => [
                  styles.toolChip,
                  (activePanel === "tags" || Boolean(tagsText.trim())) && styles.toolChipActive,
                  pressed && styles.pressed,
                ]}
              >
                <Hash
                  size={15}
                  color={
                    activePanel === "tags" || tagsText.trim() ? colors.brandPrimary : "#475569"
                  }
                />
                <AppText
                  style={[
                    styles.toolText,
                    (activePanel === "tags" || Boolean(tagsText.trim())) && styles.toolTextActive,
                  ]}
                >
                  Hashtag
                </AppText>
              </Pressable>
            </View>

            {/* Panel 1: Trình chọn địa điểm thông minh */}
            {activePanel === "location" ? (
              <View style={styles.panelBox}>
                <View style={styles.panelSearchRow}>
                  <Search size={15} color="#64748B" />
                  <TextInput
                    value={locationQuery}
                    onChangeText={setLocationQuery}
                    placeholder="Tìm hoặc nhập địa điểm check-in..."
                    placeholderTextColor="#94A3B8"
                    style={styles.extraInput}
                    returnKeyType="done"
                    onSubmitEditing={() => handleSelectLocation(locationQuery)}
                  />
                  {locationQuery.trim() ? (
                    <Pressable
                      onPress={() => handleSelectLocation(locationQuery)}
                      style={styles.applyBtn}
                    >
                      <Check size={14} color="#FFFFFF" />
                      <AppText style={styles.applyBtnText}>Chọn</AppText>
                    </Pressable>
                  ) : null}
                </View>

                {filteredLocations.length > 0 ? (
                  <View style={styles.suggestionGrid}>
                    {filteredLocations.map((loc) => {
                      const isPicked = locationName === loc.name;
                      return (
                        <Pressable
                          key={String(loc.id)}
                          onPress={() => handleSelectLocation(loc.name)}
                          style={[styles.locPill, isPicked && styles.locPillActive]}
                        >
                          <MapPin size={12} color={isPicked ? "#0284C7" : "#64748B"} />
                          <AppText
                            style={[styles.locPillText, isPicked && styles.locPillTextActive]}
                          >
                            {loc.name}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Panel 2: Gắn dịch vụ du lịch đã trải nghiệm */}
            {activePanel === "service" ? (
              <View style={styles.panelBox}>
                <View style={styles.panelSearchRow}>
                  <Search size={15} color="#64748B" />
                  <TextInput
                    value={serviceQuery}
                    onChangeText={setServiceQuery}
                    placeholder="Tìm Tour, Khách sạn, Homestay..."
                    placeholderTextColor="#94A3B8"
                    style={styles.extraInput}
                  />
                </View>

                {isSearchingServices ? (
                  <ActivityIndicator size="small" color="#0F172A" style={{ paddingVertical: 10 }} />
                ) : services.length === 0 ? (
                  <AppText style={styles.emptyPanelText}>Không tìm thấy dịch vụ phù hợp.</AppText>
                ) : (
                  <View style={styles.serviceList}>
                    {services.map((svc) => {
                      const thumb = svc.cover_image || svc.thumbnail_url || svc.images?.[0]?.url;
                      const isPicked = selectedService?.id === svc.id;
                      return (
                        <Pressable
                          key={String(svc.id)}
                          onPress={() => {
                            setSelectedService(svc);
                            if (!locationName && svc.location?.name) {
                              setLocationName(svc.location.name);
                            }
                            setActivePanel(null);
                          }}
                          style={[styles.serviceRow, isPicked && styles.serviceRowActive]}
                        >
                          {thumb ? (
                            <Image
                              source={{ uri: resolveMediaUrl(thumb) }}
                              style={styles.serviceThumb}
                            />
                          ) : (
                            <View style={styles.serviceThumbFallback}>
                              <Compass size={16} color="#64748B" />
                            </View>
                          )}
                          <View style={styles.serviceMeta}>
                            <AppText style={styles.serviceName} numberOfLines={1}>
                              {svc.name}
                            </AppText>
                            <AppText style={styles.serviceSub} numberOfLines={1}>
                              {svc.location?.name || svc.type || "Dịch vụ du lịch"}
                            </AppText>
                          </View>
                          {isPicked ? <Check size={16} color="#0284C7" /> : null}
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            ) : null}

            {/* Panel 3: Hashtag */}
            {activePanel === "tags" ? (
              <View style={styles.panelBox}>
                <View style={styles.panelSearchRow}>
                  <Hash size={15} color="#0284C7" />
                  <TextInput
                    value={tagsText}
                    onChangeText={setTagsText}
                    placeholder="VD: dalat, sanmay, review (cách nhau dấu phẩy)"
                    placeholderTextColor="#94A3B8"
                    style={styles.extraInput}
                  />
                </View>
              </View>
            ) : null}

            {errorText ? <AppText style={styles.errorText}>{errorText}</AppText> : null}
          </View>
        </View>
      </ScrollView>

      {/* Thanh đáy: Chọn quyền riêng tư + đếm ký tự */}
      <View style={styles.footerNote}>
        <Pressable
          onPress={handleCycleVisibility}
          style={({ pressed }) => [styles.visibilityBtn, pressed && styles.pressed]}
          hitSlop={6}
        >
          <VisibilityIcon size={14} color="#475569" />
          <AppText style={styles.visibilityText}>{activeVisibility.label}</AppText>
        </Pressable>
        <AppText style={styles.charCount}>{content.length}/2000</AppText>
      </View>
    </SnappyBottomSheet>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  cancelBtn: {
    paddingVertical: 6,
    paddingHorizontal: 4,
    minWidth: 52,
  },
  cancelText: {
    fontSize: 15,
    color: "#475569",
    fontWeight: "600",
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.2,
  },
  postBtn: {
    backgroundColor: "#0F172A",
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: radius.full,
    minWidth: 72,
    alignItems: "center",
  },
  postBtnDisabled: {
    backgroundColor: "#CBD5E1",
  },
  postBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  pressed: {
    opacity: 0.72,
  },
  bodyScroll: {
    flex: 1,
  },
  bodyContent: {
    padding: spacing.md,
    paddingBottom: 28,
  },
  composerRow: {
    flexDirection: "row",
    gap: 12,
  },
  leftCol: {
    alignItems: "center",
    width: 40,
  },
  threadLine: {
    width: 2,
    flex: 1,
    minHeight: 48,
    backgroundColor: "#E2E8F0",
    marginTop: 8,
    borderRadius: 1,
  },
  rightCol: {
    flex: 1,
    gap: 10,
  },
  authorHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  authorName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  authorHandle: {
    fontSize: 13,
    color: "#64748B",
  },
  contentInput: {
    fontSize: 15.5,
    lineHeight: 22.5,
    color: "#0F172A",
    minHeight: 96,
    textAlignVertical: "top",
    padding: 0,
  },
  selectedChipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  attachedLocationChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#F1F5F9",
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: "100%",
  },
  attachedLocationText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#0F172A",
    flexShrink: 1,
  },
  attachedServiceChip: {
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
  attachedServiceText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.brandPrimary,
    flexShrink: 1,
  },
  photoStripWrap: {
    gap: 8,
    marginTop: 2,
  },
  photoStripHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  photoCountLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#334155",
  },
  clearPhotosText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#E11D48",
  },
  mediaPreviewList: {
    gap: 8,
    paddingRight: 12,
  },
  mediaThumbWrap: {
    height: 144,
    borderRadius: 14,
    overflow: "hidden",
    position: "relative",
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "rgba(15, 23, 42, 0.08)",
  },
  mediaThumb: {
    width: "100%",
    height: "100%",
  },
  thumbIndexPill: {
    position: "absolute",
    bottom: 6,
    left: 6,
    backgroundColor: "rgba(15, 23, 42, 0.72)",
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  thumbIndexText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  removeMediaBtn: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(15, 23, 42, 0.78)",
    alignItems: "center",
    justifyContent: "center",
  },
  addMoreTile: {
    width: 104,
    height: 144,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  addMoreText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748B",
  },
  toolsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingTop: 4,
  },
  toolChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  toolChipActive: {
    backgroundColor: "#F0F9FF",
    borderColor: "#BAE6FD",
  },
  toolText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#475569",
  },
  toolTextActive: {
    color: colors.brandPrimary,
    fontWeight: "700",
  },
  panelBox: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    padding: 10,
    gap: 10,
  },
  panelSearchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    paddingHorizontal: 10,
    minHeight: 40,
  },
  extraInput: {
    flex: 1,
    fontSize: 13.5,
    color: "#0F172A",
    paddingVertical: 6,
  },
  applyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#0F172A",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  applyBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  suggestionGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  locPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  locPillActive: {
    backgroundColor: "#F0F9FF",
    borderColor: "#7DD3FC",
  },
  locPillText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
  },
  locPillTextActive: {
    color: "#0284C7",
    fontWeight: "700",
  },
  emptyPanelText: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    paddingVertical: 8,
  },
  serviceList: {
    gap: 6,
  },
  serviceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 8,
  },
  serviceRowActive: {
    borderColor: "#7DD3FC",
    backgroundColor: "#F0F9FF",
  },
  serviceThumb: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: "#E2E8F0",
  },
  serviceThumbFallback: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  serviceMeta: {
    flex: 1,
    gap: 2,
  },
  serviceName: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#0F172A",
  },
  serviceSub: {
    fontSize: 12,
    color: "#64748B",
  },
  errorText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#BE123C",
  },
  footerNote: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingTop: 10,
    paddingBottom: 6,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    backgroundColor: "#FFFFFF",
  },
  visibilityBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: radius.full,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  visibilityText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#334155",
  },
  charCount: {
    fontSize: 12,
    fontWeight: "600",
    color: "#94A3B8",
  },
});
