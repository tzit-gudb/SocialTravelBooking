import React, { memo, useCallback, useEffect, useMemo, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import AppText from "../../../components/common/AppText";
import { resolveMediaUrl } from "../../../lib/apiClient";
import SocialMediaLightbox from "./SocialMediaLightbox";

// Cache tỷ lệ ảnh (width / height) toàn cục để cuộn bảng tin không bị giật hay đo lại kích thước
const ratioCache = new Map();

const SINGLE_MIN_RATIO = 0.75; // Tối đa dọc ~3:4 (chuẩn Instagram/Threads)
const SINGLE_MAX_RATIO = 1.91; // Tối đa ngang ~1.91:1
const MULTI_ROW_HEIGHT = 268; // Chiều cao đồng nhất cho carousel nhiều ảnh phong cách Threads
const MULTI_MIN_WIDTH = 168;
const MULTI_MAX_WIDTH = 312;

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function getInitialRatio(item) {
  const uri = resolveMediaUrl(item?.url);
  if (uri && ratioCache.has(uri)) {
    return ratioCache.get(uri);
  }
  if (item?.width > 0 && item?.height > 0) {
    const r = item.width / item.height;
    if (uri) ratioCache.set(uri, r);
    return r;
  }
  return null;
}

/**
 * Thư viện ảnh thích ứng đa tỷ lệ phong cách Threads / Instagram:
 * - 1 ảnh: Tự thích ứng theo tỉ lệ gốc (kẹp gọn trong [3:4, 1.91:1], cao tối đa 410px).
 * - 2+ ảnh (không giới hạn số lượng): Dải cuộn ngang đồng nhất chiều cao (268px),
 *   mỗi ảnh giữ nguyên tỉ lệ tự nhiên (dọc gọn, vuông cân, ngang rộng) tạo cảm giác liền mạch,
 *   kèm badge chỉ số ảnh (1/N) và chạm mở Lightbox toàn màn hình.
 */
function SocialMediaGallery({ media = [] }) {
  const validMedia = useMemo(
    () => (Array.isArray(media) ? media.filter((m) => m?.url) : []),
    [media],
  );

  const [ratios, setRatios] = useState(() => {
    const map = {};
    validMedia.forEach((m) => {
      const uri = resolveMediaUrl(m.url);
      const cached = getInitialRatio(m);
      if (uri && cached) map[uri] = cached;
    });
    return map;
  });

  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState(null);

  useEffect(() => {
    let active = true;
    validMedia.forEach((item) => {
      const uri = resolveMediaUrl(item.url);
      if (!uri || ratioCache.has(uri)) return;
      if (item.width > 0 && item.height > 0) {
        const r = item.width / item.height;
        ratioCache.set(uri, r);
        if (active) setRatios((prev) => ({ ...prev, [uri]: r }));
        return;
      }

      Image.getSize(
        uri,
        (w, h) => {
          if (w > 0 && h > 0) {
            const r = w / h;
            ratioCache.set(uri, r);
            if (active) {
              setRatios((prev) => (prev[uri] === r ? prev : { ...prev, [uri]: r }));
            }
          }
        },
        () => {
          // Giữ tỷ lệ mặc định nếu không đọc được metadata kích thước
        },
      );
    });

    return () => {
      active = false;
    };
  }, [validMedia]);

  // Tính mảng vị trí tích lũy để cập nhật badge "2 / N" chính xác khi lướt ngang
  const tileWidths = useMemo(
    () =>
      validMedia.map((item) => {
        const uri = resolveMediaUrl(item.url);
        const natural = ratios[uri] || ratioCache.get(uri) || 0.85;
        return Math.round(clamp(MULTI_ROW_HEIGHT * natural, MULTI_MIN_WIDTH, MULTI_MAX_WIDTH));
      }),
    [validMedia, ratios],
  );

  const handleMultiScroll = useCallback(
    (event) => {
      const x = event?.nativeEvent?.contentOffset?.x || 0;
      let acc = 0;
      let bestIdx = 0;
      for (let i = 0; i < tileWidths.length; i += 1) {
        const center = acc + tileWidths[i] * 0.5;
        if (x + 120 >= acc && x <= center + tileWidths[i] * 0.35) {
          bestIdx = i;
          break;
        }
        acc += tileWidths[i] + 8;
        bestIdx = i;
      }
      setActiveIndex(bestIdx);
    },
    [tileWidths],
  );

  if (validMedia.length === 0) return null;

  // ── Trường hợp 1 ảnh duy nhất ──
  if (validMedia.length === 1) {
    const uri = resolveMediaUrl(validMedia[0].url);
    const natural = ratios[uri] || ratioCache.get(uri) || 1.25;
    const clampedRatio = clamp(natural, SINGLE_MIN_RATIO, SINGLE_MAX_RATIO);

    return (
      <View style={styles.singleWrap}>
        <Pressable
          onPress={() => setLightboxIndex(0)}
          style={({ pressed }) => [styles.singleFrame, pressed && styles.imagePressed]}
          accessibilityLabel="Xem ảnh toàn màn hình"
        >
          <Image
            source={{ uri }}
            style={[styles.singleImage, { aspectRatio: clampedRatio }]}
            resizeMode="cover"
          />
        </Pressable>

        <SocialMediaLightbox
          visible={lightboxIndex !== null}
          media={validMedia}
          initialIndex={lightboxIndex ?? 0}
          onClose={() => setLightboxIndex(null)}
        />
      </View>
    );
  }

  // ── Trường hợp 2+ ảnh (Carousel Threads/Instagram đồng nhất chiều cao) ──
  return (
    <View style={styles.multiWrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        scrollEventThrottle={32}
        onScroll={handleMultiScroll}
        contentContainerStyle={styles.multiRow}
      >
        {validMedia.map((item, idx) => {
          const uri = resolveMediaUrl(item.url);
          const tileW = tileWidths[idx] || 228;
          return (
            <Pressable
              key={String(item.id || `${uri}-${idx}`)}
              onPress={() => setLightboxIndex(idx)}
              style={({ pressed }) => [
                styles.multiFrame,
                { width: tileW, height: MULTI_ROW_HEIGHT },
                pressed && styles.imagePressed,
              ]}
              accessibilityLabel={`Xem ảnh ${idx + 1} trên ${validMedia.length}`}
            >
              <Image source={{ uri }} style={styles.multiImage} resizeMode="cover" />
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Badge chỉ số góc trên phải (VD: 1 / 8) */}
      <View pointerEvents="none" style={styles.counterBadge}>
        <AppText style={styles.counterBadgeText}>
          {Math.min(activeIndex + 1, validMedia.length)} / {validMedia.length}
        </AppText>
      </View>

      <SocialMediaLightbox
        visible={lightboxIndex !== null}
        media={validMedia}
        initialIndex={lightboxIndex ?? 0}
        onClose={() => setLightboxIndex(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  singleWrap: {
    marginTop: 2,
  },
  singleFrame: {
    width: "100%",
    maxHeight: 410,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "rgba(15, 23, 42, 0.06)",
  },
  singleImage: {
    width: "100%",
    maxHeight: 410,
    backgroundColor: "#F1F5F9",
  },
  multiWrap: {
    position: "relative",
    marginTop: 2,
  },
  multiRow: {
    gap: 8,
    paddingRight: 16,
  },
  multiFrame: {
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "rgba(15, 23, 42, 0.06)",
  },
  multiImage: {
    width: "100%",
    height: "100%",
    backgroundColor: "#F1F5F9",
  },
  imagePressed: {
    opacity: 0.92,
  },
  counterBadge: {
    position: "absolute",
    top: 10,
    right: 10,
    backgroundColor: "rgba(15, 23, 42, 0.72)",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
  },
  counterBadgeText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: 0.2,
  },
});

export default memo(SocialMediaGallery);
