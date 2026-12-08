import React, { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react-native";
import AppText from "./AppText";
import { colors, radius, spacing } from "../../theme/tokens";

const TONE_MAP = {
  success: {
    rail: "#059669",
    iconBg: "#ECFDF5",
    iconColor: "#059669",
    Icon: CheckCircle2,
  },
  error: {
    rail: "#E11D48",
    iconBg: "#FFF1F2",
    iconColor: "#E11D48",
    Icon: AlertCircle,
  },
  warning: {
    rail: "#D97706",
    iconBg: "#FFFBEB",
    iconColor: "#D97706",
    Icon: AlertTriangle,
  },
  info: {
    rail: colors.brandPrimary,
    iconBg: "#F0F9FF",
    iconColor: colors.brandPrimary,
    Icon: Info,
  },
};

/**
 * Thông báo nổi chuẩn Design System sáng gọn cho Mobile (không đẩy giật layout, tôn trọng SafeArea).
 */
export default function FloatingToast({
  visible = false,
  tone = "info",
  title = "",
  message = "",
  onPress = null,
  onClose = null,
}) {
  const insets = useSafeAreaInsets();
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-14)).current;

  useEffect(() => {
    if (!visible) return;

    opacity.setValue(0);
    translateY.setValue(-14);

    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 210,
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        tension: 95,
        friction: 11,
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, title, message, opacity, translateY]);

  if (!visible || (!title && !message)) return null;

  const palette = TONE_MAP[tone] || TONE_MAP.info;
  const StatusIcon = palette.Icon;
  const primaryText = title || message;
  const secondaryText = title ? message : "";

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.host,
        {
          top: Math.max(insets.top + 8, 16),
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      <Pressable
        onPress={onPress || onClose}
        style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
        accessibilityRole="alert"
      >
        <View style={[styles.rail, { backgroundColor: palette.rail }]} />

        <View style={[styles.iconWrap, { backgroundColor: palette.iconBg }]}>
          <StatusIcon size={16} color={palette.iconColor} strokeWidth={2.2} />
        </View>

        <View style={styles.content}>
          <AppText style={styles.title} numberOfLines={secondaryText ? 1 : 2}>
            {primaryText}
          </AppText>
          {secondaryText ? (
            <AppText style={styles.message} numberOfLines={2}>
              {secondaryText}
            </AppText>
          ) : null}
        </View>

        {onClose ? (
          <Pressable
            onPress={onClose}
            hitSlop={12}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel="Đóng thông báo"
          >
            <X size={15} color="#64748B" />
          </Pressable>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: "absolute",
    left: spacing.md,
    right: spacing.md,
    zIndex: 999,
    alignItems: "center",
  },
  card: {
    width: "100%",
    maxWidth: 420,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: radius.lg,
    paddingVertical: 12,
    paddingLeft: 14,
    paddingRight: 10,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 8,
    overflow: "hidden",
  },
  cardPressed: {
    backgroundColor: "#F8FAFC",
  },
  rail: {
    position: "absolute",
    left: 0,
    top: 10,
    bottom: 10,
    width: 3,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#0F172A",
    lineHeight: 18,
  },
  message: {
    fontSize: 12.5,
    color: "#64748B",
    lineHeight: 17,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
});
