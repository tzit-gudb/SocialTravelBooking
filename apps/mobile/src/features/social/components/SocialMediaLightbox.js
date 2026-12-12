import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { ChevronLeft, ChevronRight, X } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { resolveMediaUrl } from "../../../lib/apiClient";

/**
 * Lightbox toàn màn hình xem danh sách ảnh bài đăng (hỗ trợ số lượng ảnh không giới hạn).
 * - Vuốt ngang chuyển ảnh mượt với FlatList pagingEnabled
 * - Giữ nguyên tỉ lệ ảnh gốc (resizeMode="contain")
 * - Hiển thị chỉ số ảnh hiện tại (1 / N) và nút điều hướng cho Web/Desktop
 */
export default function SocialMediaLightbox({ visible, media = [], initialIndex = 0, onClose }) {
  const { width, height } = useWindowDimensions();
  const listRef = useRef(null);
  const [currentIndex, setCurrentIndex] = useState(initialIndex);

  useEffect(() => {
    if (visible) {
      const safeIdx = Math.max(0, Math.min(initialIndex, Math.max(media.length - 1, 0)));
      setCurrentIndex(safeIdx);
      const timer = setTimeout(() => {
        listRef.current?.scrollToOffset({ offset: safeIdx * width, animated: false });
      }, 20);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [visible, initialIndex, media.length, width]);

  const scrollToIndex = useCallback(
    (nextIdx) => {
      if (nextIdx < 0 || nextIdx >= media.length) return;
      setCurrentIndex(nextIdx);
      listRef.current?.scrollToOffset({ offset: nextIdx * width, animated: true });
    },
    [media.length, width],
  );

  const handleMomentumEnd = useCallback(
    (event) => {
      const offsetX = event?.nativeEvent?.contentOffset?.x || 0;
      if (width > 0) {
        const idx = Math.round(offsetX / width);
        setCurrentIndex(Math.max(0, Math.min(idx, media.length - 1)));
      }
    },
    [width, media.length],
  );

  if (!visible || !media.length) return null;

  return (
    <Modal
      visible={visible}
      transparent={false}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <StatusBar barStyle="light-content" backgroundColor="#020617" />

        {/* Thanh trên cùng: đếm ảnh + nút đóng */}
        <View style={styles.topBar}>
          <View style={styles.counterPill}>
            <AppText style={styles.counterText}>
              {currentIndex + 1} / {media.length}
            </AppText>
          </View>

          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.closeBtn, pressed && styles.btnPressed]}
            hitSlop={10}
            accessibilityLabel="Đóng trình xem ảnh"
          >
            <X size={22} color="#FFFFFF" />
          </Pressable>
        </View>

        {/* Trình lướt ảnh toàn màn hình */}
        <FlatList
          ref={listRef}
          data={media}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item, idx) => String(item.id || item.url || idx)}
          onMomentumScrollEnd={handleMomentumEnd}
          getItemLayout={(_, index) => ({
            length: width,
            offset: width * index,
            index,
          })}
          renderItem={({ item }) => (
            <View style={[styles.slide, { width, height }]}>
              <Image
                source={{ uri: resolveMediaUrl(item.url) }}
                style={{ width, height: height * 0.78 }}
                resizeMode="contain"
              />
            </View>
          )}
        />

        {/* Nút điều hướng Trái/Phải tiện lợi trên Web & Tablet */}
        {media.length > 1 && currentIndex > 0 ? (
          <Pressable
            onPress={() => scrollToIndex(currentIndex - 1)}
            style={({ pressed }) => [
              styles.navBtn,
              styles.navBtnLeft,
              pressed && styles.btnPressed,
            ]}
            accessibilityLabel="Ảnh trước"
          >
            <ChevronLeft size={24} color="#FFFFFF" />
          </Pressable>
        ) : null}

        {media.length > 1 && currentIndex < media.length - 1 ? (
          <Pressable
            onPress={() => scrollToIndex(currentIndex + 1)}
            style={({ pressed }) => [
              styles.navBtn,
              styles.navBtnRight,
              pressed && styles.btnPressed,
            ]}
            accessibilityLabel="Ảnh tiếp theo"
          >
            <ChevronRight size={24} color="#FFFFFF" />
          </Pressable>
        ) : null}

        {/* Dải chấm chỉ báo nhỏ ở đáy */}
        {media.length > 1 && media.length <= 12 ? (
          <View style={styles.dotsBar}>
            {media.map((item, idx) => (
              <Pressable
                key={String(item.id || idx)}
                onPress={() => scrollToIndex(idx)}
                style={[styles.dot, idx === currentIndex && styles.dotActive]}
              />
            ))}
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#020617",
  },
  topBar: {
    position: "absolute",
    top: Platform.OS === "ios" ? 52 : 20,
    left: 16,
    right: 16,
    zIndex: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  counterPill: {
    backgroundColor: "rgba(15, 23, 42, 0.72)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.16)",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  counterText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(15, 23, 42, 0.72)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  slide: {
    alignItems: "center",
    justifyContent: "center",
  },
  navBtn: {
    position: "absolute",
    top: "50%",
    marginTop: -22,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(15, 23, 42, 0.65)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.18)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 20,
  },
  navBtnLeft: {
    left: 14,
  },
  navBtnRight: {
    right: 14,
  },
  btnPressed: {
    opacity: 0.75,
    transform: [{ scale: 0.94 }],
  },
  dotsBar: {
    position: "absolute",
    bottom: Platform.OS === "ios" ? 38 : 24,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255, 255, 255, 0.32)",
  },
  dotActive: {
    width: 18,
    backgroundColor: "#FFFFFF",
  },
});
