import apiClient from "../../../lib/apiClient";

const systemNotificationApi = {
  async list({ category = "all", page = 1, perPage = 30 } = {}) {
    const params = new URLSearchParams();
    if (category) params.set("category", category);
    params.set("page", String(page));
    params.set("per_page", String(perPage));
    const res = await apiClient.get(`/tourist/notifications?${params.toString()}`);
    return {
      items: Array.isArray(res?.data) ? res.data : [],
      unreadCount: Number(res?.unread_count || 0),
      meta: res?.meta || { current_page: 1, last_page: 1, total: 0 },
    };
  },

  async getUnreadCount() {
    const res = await apiClient.get("/tourist/notifications/unread-count");
    return Number(res?.data?.unread_count || 0);
  },

  async markRead(id) {
    const res = await apiClient.post(`/tourist/notifications/${id}/read`, {});
    return res?.data || null;
  },

  async markAllRead() {
    const res = await apiClient.post("/tourist/notifications/read-all", {});
    return res?.data || { marked_read: 0, unread_count: 0 };
  },
};

export default systemNotificationApi;
