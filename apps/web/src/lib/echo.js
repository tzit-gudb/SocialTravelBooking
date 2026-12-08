import Echo from "laravel-echo";
import Pusher from "pusher-js";
import { auth } from "./firebase.config";
import { tokenStorage } from "./apiClient";
import { queryClient } from "./queryClient";

window.Pusher = Pusher;

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1";

async function resolveRealtimeToken() {
  const saved = tokenStorage.getToken();
  if (saved) return saved;
  if (auth?.currentUser) {
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }
  return null;
}

export const echo = new Echo({
  broadcaster: "reverb",
  key: import.meta.env.VITE_REVERB_APP_KEY,
  wsHost: import.meta.env.VITE_REVERB_HOST ?? "localhost",
  wsPort: import.meta.env.VITE_REVERB_PORT ?? 8080,
  wssPort: import.meta.env.VITE_REVERB_PORT ?? 8080,
  forceTLS: (import.meta.env.VITE_REVERB_SCHEME ?? "http") === "https",
  enabledTransports: ["ws", "wss"],
  authorizer: (channel) => ({
    authorize: async (socketId, callback) => {
      try {
        const token = await resolveRealtimeToken();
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
          callback(new Error(`Channel auth failed (${res.status})`), null);
          return;
        }

        const data = await res.json();
        callback(null, data);
      } catch (err) {
        callback(err instanceof Error ? err : new Error("Channel auth error"), null);
      }
    },
  }),
});

// Tự động đồng bộ lại dữ liệu TanStack Query khi trình duyệt khôi phục kết nối mạng
if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    queryClient.invalidateQueries();
  });
}
