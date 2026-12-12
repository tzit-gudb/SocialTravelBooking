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
 * BottomSheet mượt 60fps & tự thích ứng hoàn hảo với bàn phím trên Android (adjustResize / edge-to-edge), iOS và Web:
 * - Đo chiều cao vùng hiển thị thực tế của Modal (`containerHeight`) kết hợp lắng nghe chiều cao bàn phím (`keyboardHeight`).
 * - Nếu OS chưa tự thu gọn Modal khi bàn phím bật (Android edge-to-edge / iOS), tự động cộng khoảng đệm đáy bằng đúng
 *   chiều cao bàn phím và giới hạn chiều cao sheet nằm gọn trong phần màn hình phía trên bàn phím (chừa an toàn status bar).
 * - Header & ô nhập liệu KHÔNG BAO GIỜ bị đẩy vượt quá mép trên màn hình.
 */
export default function SnappyBottomSheet({ visible, onClose, heightPercent = 0.92, children }) {
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const offscreenY = Math.max(windowHeight, 640);

  const [mounted, setMounted] = useState(visible);
  const [containerHeight, setContainerHeight] = useState(windowHeight);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const translateY = useRef(new Animated.Value(offscreenY)).current;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const isClosingRef = useRef(false);

  // Theo dõi chiều cao bàn phím theo thời gian thực (Android & iOS)
  useEffect(() => {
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
          useNativeDriver: true,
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
          useNativeDriver: true,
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
              useNativeDriver: true,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(translateY, {
            toValue: 0,
            damping: 24,
            stiffness: 280,
            overshootClamping: true,
            useNativeDriver: true,
          }).start();
        },
      }),
    [translateY, animateClose],
  );

  if (!mounted) return null;

  // Phát hiện tự động xem hệ điều hành đã tự thu gọn Modal hay chưa khi bàn phím mở
  const measuredHeight = containerHeight > 100 ? containerHeight : windowHeight;
  const osAlreadyResized =
    keyboardHeight > 0 && windowHeight - measuredHeight >= keyboardHeight * 0.45;
  const effectiveBottomOffset = keyboardHeight > 0 && !osAlreadyResized ? keyboardHeight : 0;

  // Vùng khả dụng thực tế phía trên bàn phím, luôn chừa khoảng an toàn cho thanh trạng thái trên cùng
  const topSafeGap = Math.max(insets.top || 0, Platform.OS === "ios" ? 44 : 28) + 8;
  const visibleSpaceAboveKeyboard = Math.max(
    240,
    measuredHeight - effectiveBottomOffset - topSafeGap,
  );
  const desiredSheetHeight = Math.round(windowHeight * heightPercent);
  const finalSheetHeight = Math.min(desiredSheetHeight, visibleSpaceAboveKeyboard);

  return (
    <Modal
      visible={mounted}
      animationType="none"
      transparent
      statusBarTranslucent={Platform.OS === "ios"}
      onRequestClose={() => animateClose(true)}
    >
      <View
        style={[styles.overlay, { paddingBottom: effectiveBottomOffset }]}
        onLayout={(e) => {
          const h = e?.nativeEvent?.layout?.height;
          if (h && h > 100) {
            setContainerHeight(h);
          }
        }}
      >
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <Pressable
            style={styles.backdropTouch}
            onPress={() => animateClose(true)}
            accessibilityLabel="Đóng hộp thoại"
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheet,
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
