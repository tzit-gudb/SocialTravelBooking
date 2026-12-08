import "./src/lib/webPolyfills";
import React, { useEffect, useState } from "react";
import { Platform, View, StyleSheet } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { NavigationContainer } from "@react-navigation/native";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./src/lib/queryClient";
import { echo, registerMobileNetworkReconnectSync } from "./src/lib/echo";
import FloatingToast from "./src/components/common/FloatingToast";
import { useFonts, Quicksand_600SemiBold, Quicksand_700Bold } from "@expo-google-fonts/quicksand";
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from "@expo-google-fonts/plus-jakarta-sans";
import { AuthProvider } from "./src/features/auth/context/AuthContext";
import { useAuth } from "./src/hooks/useAuth";
import {
  ExploreDataProvider,
  useExploreData,
} from "./src/features/explore/context/ExploreDataContext";
import { SearchFilterProvider } from "./src/context/SearchFilterContext";
import { PendingBookingProvider } from "./src/context/PendingBookingContext";
import RootNavigator from "./src/navigation/RootNavigator";
import SplashScreen from "./src/features/splash/screens/SplashScreen";
import { colors } from "./src/theme/tokens";

function AppBootstrapShell({ fontsLoaded }) {
  const { isLoading: authLoading, isAuthenticated, user } = useAuth();
  const { isBootstrapped } = useExploreData();
  const [isSplashDone, setIsSplashDone] = useState(false);
  const [couponToast, setCouponToast] = useState(null);

  // Tự động đồng bộ lại cache & nối lại WebSocket khi thiết bị khôi phục kết nối mạng
  useEffect(() => {
    const unsubscribeNetInfo = registerMobileNetworkReconnectSync();
    return () => {
      unsubscribeNetInfo?.();
    };
  }, []);

  // Lắng nghe sự kiện Admin tặng mã giảm giá riêng tư trên `private-user.{userId}`
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return undefined;

    const channel = echo.private(`user.${user.id}`);
    let timerId = null;

    const handleCouponGranted = (payload) => {
      if (!payload?.code) return;
      const discountLabel =
        payload.type === "fixed"
          ? `${Number(payload.discount_value || 0).toLocaleString("vi-VN")}₫`
          : `${payload.discount_value}%`;

      setCouponToast({
        title: `Đã nhận mã ưu đãi ${payload.code}`,
        message: `Giảm ${discountLabel}${payload.note ? ` · ${payload.note}` : " cho đơn đặt tiếp theo."}`,
      });

      if (timerId) clearTimeout(timerId);
      timerId = setTimeout(() => setCouponToast(null), 6000);
    };

    channel.listen(".coupon.granted", handleCouponGranted);

    return () => {
      if (timerId) clearTimeout(timerId);
      channel.stopListening(".coupon.granted", handleCouponGranted);
    };
  }, [isAuthenticated, user?.id]);

  const isAppDataReady = fontsLoaded && !authLoading && isBootstrapped;

  if (!fontsLoaded) {
    return <View style={styles.splashFallback} />;
  }

  if (!isSplashDone) {
    return <SplashScreen isReady={isAppDataReady} onFinish={() => setIsSplashDone(true)} />;
  }

  return (
    <View style={styles.webBackdrop}>
      <View style={styles.shellRoot}>
        <NavigationContainer>
          <StatusBar style="dark" />
          <RootNavigator />
        </NavigationContainer>
        <FloatingToast
          visible={Boolean(couponToast)}
          tone="success"
          title={couponToast?.title || ""}
          message={couponToast?.message || ""}
          onClose={() => setCouponToast(null)}
        />
      </View>
    </View>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Quicksand_600SemiBold,
    Quicksand_700Bold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });
  const [fontTimedOut, setFontTimedOut] = useState(false);

  useEffect(() => {
    if (fontsLoaded || fontError) return undefined;
    const timer = setTimeout(() => setFontTimedOut(true), 2500);
    return () => clearTimeout(timer);
  }, [fontsLoaded, fontError]);

  const effectiveFontsReady = fontsLoaded || Boolean(fontError) || fontTimedOut;

  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <AuthProvider>
          <ExploreDataProvider>
            <SearchFilterProvider>
              <PendingBookingProvider>
                <AppBootstrapShell fontsLoaded={effectiveFontsReady} />
              </PendingBookingProvider>
            </SearchFilterProvider>
          </ExploreDataProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

const styles = StyleSheet.create({
  webBackdrop: {
    flex: 1,
    backgroundColor: Platform.OS === "web" ? "#F1F5F9" : colors.surfaceBase,
    alignItems: Platform.OS === "web" ? "center" : "stretch",
  },
  shellRoot: {
    flex: 1,
    width: "100%",
    ...(Platform.OS === "web"
      ? {
          maxWidth: 480,
          backgroundColor: colors.surfaceBase,
          overflow: "hidden",
        }
      : {}),
  },
  splashFallback: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
  },
});
