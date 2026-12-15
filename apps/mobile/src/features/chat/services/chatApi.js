import apiClient from "../../../lib/apiClient";

const chatApi = {
  async listConversations() {
    const res = await apiClient.get("/tourist/conversations");
    return {
      items: Array.isArray(res?.data) ? res.data : [],
      unreadTotal: Number(res?.unread_total || 0),
    };
  },

  async openConversation({ providerId, serviceId = null }) {
    const res = await apiClient.post("/tourist/conversations", {
      provider_id: providerId,
      service_id: serviceId || null,
    });
    return res?.data || null;
  },

  async getMessages(conversationId, limit = 80) {
    const res = await apiClient.get(
      `/tourist/conversations/${conversationId}/messages?limit=${limit}`,
    );
    return res?.data || { conversation: null, messages: [] };
  },

  async sendMessage(conversationId, { content, serviceId = null }) {
    const res = await apiClient.post(`/tourist/conversations/${conversationId}/messages`, {
      content,
      service_id: serviceId || null,
    });
    return res?.data || null;
  },
};

export default chatApi;
