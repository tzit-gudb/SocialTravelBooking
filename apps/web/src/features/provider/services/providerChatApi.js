import apiClient from "../../../lib/apiClient";

const providerChatApi = {
  async listConversations(q = "") {
    const params = new URLSearchParams();
    if (q && q.trim()) params.set("q", q.trim());
    const qs = params.toString();
    return apiClient.get(`/provider/conversations${qs ? `?${qs}` : ""}`);
  },

  async getMessages(conversationId, limit = 80) {
    return apiClient.get(`/provider/conversations/${conversationId}/messages?limit=${limit}`);
  },

  async sendMessage(conversationId, content) {
    return apiClient.post(`/provider/conversations/${conversationId}/messages`, { content });
  },
};

export default providerChatApi;
