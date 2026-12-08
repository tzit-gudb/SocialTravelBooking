import apiClient from "../../../lib/apiClient";

export const aiTripPlannerApi = {
  async chat({ message, sessionId = null, requestId = null }) {
    const payload = { message };
    if (sessionId) {
      payload.session_id = sessionId;
    }
    if (requestId) {
      payload.request_id = requestId;
    }
    return apiClient.post("/tourist/ai/trip-planner", payload);
  },

  async listSessions() {
    return apiClient.get("/tourist/ai/sessions");
  },

  async getSession(sessionId) {
    return apiClient.get(`/tourist/ai/sessions/${sessionId}`);
  },

  async deleteSession(sessionId) {
    return apiClient.delete(`/tourist/ai/sessions/${sessionId}`);
  },
};

export default aiTripPlannerApi;
