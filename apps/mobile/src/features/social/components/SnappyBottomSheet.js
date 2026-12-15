import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Keyboard,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * BottomSheet mượt 60fps & tự thích ứng hoàn hảo với bàn phím trên Android, iOS và Mobile Web PWA:
 * - Trên Web PWA: khóa hoàn toàn cuộn trang nền (`position: fixed` + `overflow: hidden` + `overscrollBehavior: none`),
 *   đồng thời theo dõi `window.visualViewport` để bám gọn phía trên bàn phím ảo, không làm cuộn hay nhảy trang nền.
 * - Trên Native: đo chiều cao vùng hiển thị thực tế kết hợp lắng nghe chiều cao bàn phím (`keyboardHeight`).
 */
export default function SnappyBottomSheet({ visible, onClose, heightPercent = 0.92, children }) {
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const offscreenY = Math.max(windowHeight, 640);

  const [mounted, setMounted] = useState(visible);
  const [containerHeight, setContainerHeight] = useState(windowHeight);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [webViewport, setWebViewport] = useState(() => ({
    height:
      Platform.OS === "web" && typeof window !== "undefined"
        ? window.visualViewport?.height || window.innerHeight || windowHeight
        : windowHeight,
    offsetTop:
      Platform.OS === "web" && typeof window !== "undefined"
        ? window.visualViewport?.offsetTop || 0
        : 0,
  }));

  const translateY = useRef(new Animated.Value(offscreenY)).current;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const isClosingRef = useRef(false);

  // Trên Web PWA: khóa triệt để cuộn trang nền khi BottomSheet đang mở + bám theo visualViewport khi mở bàn phím
  useEffect(() => {
    if (
      Platform.OS !== "web" ||
      !mounted ||
      typeof window === "undefined" ||
      typeof document === "undefined"
    ) {
      return undefined;
    }

    const html = document.documentElement;
    const body = document.body;
    const scrollY = window.scrollY || window.pageYOffset || 0;

    const prevHtmlOverflow = html.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyOverscroll = body.style.overscrollBehavior;
    const prevBodyPosition = body.style.position;
    const prevBodyTop = body.style.top;
    const prevBodyLeft = body.style.left;
    const prevBodyRight = body.style.right;
    const prevBodyWidth = body.style.width;

    html.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";

    const syncVisualViewport = () => {
      const vv = window.visualViewport;
      const vpH = vv ? Math.round(vv.height) : window.innerHeight;
      const vpTop = vv ? Math.round(vv.offsetTop) : 0;
      const kbH = Math.max(0, Math.round(window.innerHeight - vpH));
      setWebViewport({ height: vpH, offsetTop: vpTop });
      setKeyboardHeight(kbH > 80 ? kbH : 0);
    };

    syncVisualViewport();

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener("resize", syncVisualViewport);
      vv.addEventListener("scroll", syncVisualViewport);
    }
    window.addEventListener("resize", syncVisualViewport);

    return () => {
      if (vv) {
        vv.removeEventListener("resize", syncVisualViewport);
        vv.removeEventListener("scroll", syncVisualViewport);
      }
      window.removeEventListener("resize", syncVisualViewport);

      html.style.overflow = prevHtmlOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevBodyOverscroll;
      body.style.position = prevBodyPosition;
      body.style.top = prevBodyTop;
      body.style.left = prevBodyLeft;
      body.style.right = prevBodyRight;
      body.style.width = prevBodyWidth;
      window.scrollTo(0, scrollY);
    };
  }, [mounted]);

  // Theo dõi chiều cao bàn phím theo thời gian thực (Android & iOS Native)
  useEffect(() => {
    if (Platform.OS === "web") return undefined;
    if (!mounted) {
      setKeyboardHeight(0);
      return undefined;
    }

    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const subShow = Keyboard.addListener(showEvent, (e) => {
      const kbH = e?.endCoordinates?.height || 0;
      setKeyboardHeight(kbH);
    });
    const subHide = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, [mounted]);

  const animateClose = useMemo(
    () =>
      (notifyParent = false) => {
        if (isClosingRef.current) return;
        isClosingRef.current = true;
        Keyboard.dismiss();

        Animated.timing(translateY, {
          toValue: offscreenY,
          duration: 185,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: Platform.OS !== "web",
        }).start(({ finished }) => {
          isClosingRef.current = false;
          if (finished) {
            setMounted(false);
            setKeyboardHeight(0);
            if (notifyParent) {
              onCloseRef.current?.();
            }
          }
        });
      },
    [offscreenY, translateY],
  );

  // Chỉ chạy animation mở/đóng khi `visible` thay đổi (không bị chạy lại khi bàn phím bật/tắt)
  useEffect(() => {
    let rafId = null;

    if (visible) {
      isClosingRef.current = false;
      translateY.stopAnimation();
      translateY.setValue(offscreenY);
      setMounted(true);

      rafId = requestAnimationFrame(() => {
        Animated.spring(translateY, {
          toValue: 0,
          damping: 26,
          stiffness: 260,
          mass: 0.9,
          overshootClamping: true,
          useNativeDriver: Platform.OS !== "web",
        }).start();
      });
    } else if (mounted) {
      animateClose(false);
    }

    return () => {
      if (rafId != null) cancelAnimationFrame(rafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const backdropOpacity = useMemo(
    () =>
      translateY.interpolate({
        inputRange: [0, offscreenY * 0.72],
        outputRange: [1, 0],
        extrapolate: "clamp",
      }),
    [translateY, offscreenY],
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gesture) =>
          gesture.dy > 4 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderMove: (_, gesture) => {
          if (gesture.dy >= 0) {
            translateY.setValue(gesture.dy);
          } else {
            translateY.setValue(gesture.dy * 0.14);
          }
        },
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dy > 110 || gesture.vy > 0.65) {
            animateClose(true);
          } else {
            Animated.spring(translateY, {
              toValue: 0,
              damping: 24,
              stiffness: 280,
              overshootClamping: true,
              useNativeDriver: Platform.OS !== "web",
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(translateY, {
            toValue: 0,
            damping: 24,
            stiffness: 280,
            overshootClamping: true,
            useNativeDriver: Platform.OS !== "web",
          }).start();
        },
      }),
    [translateY, animateClose],
  );

  if (!mounted) return null;

  const isWeb = Platform.OS === "web";
  const effectiveViewportHeight = isWeb ? webViewport.height : windowHeight;
  const measuredHeight = isWeb
    ? effectiveViewportHeight
    : containerHeight > 100
      ? containerHeight
      : windowHeight;

  const osAlreadyResized =
    !isWeb && keyboardHeight > 0 && windowHeight - measuredHeight >= keyboardHeight * 0.45;
  const effectiveBottomOffset =
    !isWeb && keyboardHeight > 0 && !osAlreadyResized ? keyboardHeight : 0;

  const topSafeGap = isWeb ? 12 : Math.max(insets.top || 0, Platform.OS === "ios" ? 44 : 28) + 8;
  const visibleSpaceAboveKeyboard = Math.max(
    240,
    measuredHeight - effectiveBottomOffset - topSafeGap,
  );
  const desiredSheetHeight = Math.round(effectiveViewportHeight * heightPercent);
  const finalSheetHeight = Math.min(desiredSheetHeight, visibleSpaceAboveKeyboard);

  const webOverlayStyle = isWeb
    ? {
        position: "fixed",
        top: webViewport.offsetTop,
        left: 0,
        right: 0,
        height: webViewport.height,
        overscrollBehavior: "contain",
        touchAction: "none",
      }
    : null;

  return (
    <Modal
      visible={mounted}
      animationType="none"
      transparent
      statusBarTranslucent={Platform.OS === "ios"}
      onRequestClose={() => animateClose(true)}
    >
      <View
        style={[styles.overlay, { paddingBottom: effectiveBottomOffset }, webOverlayStyle]}
        onLayout={(e) => {
          const h = e?.nativeEvent?.layout?.height;
          if (!isWeb && h && h > 100) {
            setContainerHeight(h);
          }
        }}
      >
        <Animated.View
          style={[styles.backdrop, { opacity: backdropOpacity }, isWeb && styles.webNoTouch]}
        >
          <Pressable
            style={styles.backdropTouch}
            onPress={() => animateClose(true)}
            accessibilityLabel="Đóng hộp thoại"
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheet,
            isWeb && styles.webSheetContain,
            {
              height: finalSheetHeight,
              paddingBottom:
                keyboardHeight > 0 ? 6 : Platform.OS === "ios" ? Math.max(insets.bottom, 20) : 10,
              transform: [{ translateY }],
            },
          ]}
        >
          {/* Vùng kéo thanh gạch ngang xuống để đóng BottomSheet */}
          <View style={styles.dragArea} {...panResponder.panHandlers}>
            <View style={styles.handleBar} />
          </View>

          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(15, 23, 42, 0.52)",
  },
  webNoTouch: {
    touchAction: "none",
  },
  webSheetContain: {
    overscrollBehavior: "contain",
    touchAction: "pan-y",
  },
  backdropTouch: {
    flex: 1,
  },
  sheet: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    overflow: "hidden",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.14,
    shadowRadius: 20,
    elevation: 18,
  },
  dragArea: {
    width: "100%",
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  handleBar: {
    width: 42,
    height: 4.5,
    borderRadius: 999,
    backgroundColor: "#CBD5E1",
  },
});
