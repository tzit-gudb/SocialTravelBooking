import { Platform } from "react-native";
import Echo from "laravel-echo";
import * as PusherModule from "pusher-js";
import NetInfo from "@react-native-community/netinfo";
import { API_BASE_URL, mobileSessionStore } from "./apiClient";
import { auth as firebaseAuth } from "./firebase.config";
import { queryClient } from "./queryClient";

// pusher-js bản React Native export dạng { Pusher } thay vì default constructor
const PusherClient = PusherModule.Pusher || PusherModule.default || PusherModule;

// Tương thích cả React Native lẫn trình duyệt Web/iOS PWA
if (typeof globalThis !== "undefined") {
  globalThis.Pusher = PusherClient;
}

function resolveFallbackReverbHost() {
  const match = String(API_BASE_URL || "").match(/^https?:\/\/([^/:]+)/i);
  return match?.[1] || "localhost";
}

function resolveReverbScheme() {
  if (process.env.EXPO_PUBLIC_REVERB_SCHEME) {
    return process.env.EXPO_PUBLIC_REVERB_SCHEME;
  }
  if (
    Platform.OS === "web" &&
    typeof window !== "undefined" &&
    window.location?.protocol === "https:"
  ) {
    return "https";
  }
  return "http";
}

const REVERB_SCHEME = resolveReverbScheme();
const REVERB_IS_TLS = REVERB_SCHEME === "https";
const REVERB_PORT = Number(process.env.EXPO_PUBLIC_REVERB_PORT) || (REVERB_IS_TLS ? 443 : 8080);

async function resolveMobileRealtimeToken() {
  const saved = mobileSessionStore.getToken();
  if (saved) return saved;
  if (firebaseAuth?.currentUser) {
    try {
      return await firebaseAuth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }
  return null;
}

export const echo = new Echo({
  broadcaster: "reverb",
  Pusher: PusherClient,
  key: process.env.EXPO_PUBLIC_REVERB_APP_KEY || "dlx565iyhajqkg8t2mxm",
  wsHost: process.env.EXPO_PUBLIC_REVERB_HOST || resolveFallbackReverbHost(),
  wsPort: REVERB_PORT,
  wssPort: REVERB_PORT,
  forceTLS: REVERB_IS_TLS,
  enabledTransports: ["ws", "wss"],
  authorizer: (channel) => ({
    authorize: async (socketId, callback) => {
      try {
        const token = await resolveMobileRealtimeToken();
        const res = await fetch(`${API_BASE_URL}/broadcasting/auth`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            socket_id: socketId,
            channel_name: channel.name,
          }),
        });

        if (!res.ok) {
          callback(new Error(`Private channel auth failed (${res.status})`), null);
          return;
        }

        const data = await res.json();
        callback(null, data);
      } catch (err) {
        callback(err instanceof Error ? err : new Error("Private channel auth error"), null);
      }
    },
  }),
});

// Tự động đồng bộ lại TanStack Query & kết nối lại WebSocket khi thiết bị có mạng trở lại
let wasDisconnected = false;
export function registerMobileNetworkReconnectSync() {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    const handleOnline = () => {
      try {
        echo.connector?.pusher?.connect?.();
      } catch {
        // Bỏ qua nếu socket đã tự nối lại
      }
      queryClient.invalidateQueries();
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }

  return NetInfo.addEventListener((state) => {
    const isOnline = Boolean(state.isConnected && state.isInternetReachable !== false);
    if (!isOnline) {
      wasDisconnected = true;
      return;
    }

    if (wasDisconnected) {
      wasDisconnected = false;
      try {
        echo.connector?.pusher?.connect?.();
      } catch {
        // Bỏ qua nếu socket đã tự nối lại
      }
      queryClient.invalidateQueries();
    }
  });
}
