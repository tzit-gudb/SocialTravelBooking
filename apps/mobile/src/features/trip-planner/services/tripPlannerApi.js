import apiClient from "../../../lib/apiClient";

export const tripPlannerApi = {
  async getMeta() {
    return apiClient.get("/trip-planner/meta");
  },

  async searchPois(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== "") {
        query.set(k, String(v));
      }
    });
    const qs = query.toString();
    return apiClient.get(`/trip-planner/pois/search${qs ? `?${qs}` : ""}`);
  },

  async getMapPins(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== "") {
        query.set(k, String(v));
      }
    });
    const qs = query.toString();
    return apiClient.get(`/trip-planner/pois/map-pins${qs ? `?${qs}` : ""}`);
  },

  async discover(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== "") {
        query.set(k, String(v));
      }
    });
    const qs = query.toString();
    return apiClient.get(`/trip-planner/discover${qs ? `?${qs}` : ""}`);
  },

  async getPublicItinerary(id) {
    return apiClient.get(`/trip-planner/public/${id}`);
  },

  async routeMetrics(points) {
    return apiClient.post("/trip-planner/route-metrics", { points });
  },

  async aiGenerate(payload) {
    return apiClient.post("/trip-planner/ai-generate", payload);
  },

  async suggestAlternatives(payload) {
    return apiClient.post("/trip-planner/suggest-alternatives", payload);
  },

  async listItineraries() {
    return apiClient.get("/trip-planner/itineraries");
  },

  async getItinerary(id) {
    return apiClient.get(`/trip-planner/itineraries/${id}`);
  },

  async createItinerary(payload) {
    return apiClient.post("/trip-planner/itineraries", payload);
  },

  async updateItinerary(id, payload) {
    return apiClient.put(`/trip-planner/itineraries/${id}`, payload);
  },

  async deleteItinerary(id) {
    return apiClient.delete(`/trip-planner/itineraries/${id}`);
  },

  async recalculateRoute(id) {
    return apiClient.post(`/trip-planner/itineraries/${id}/recalculate-route`, {});
  },

  async shareItinerary(id, payload) {
    return apiClient.post(`/trip-planner/itineraries/${id}/share`, payload);
  },

  async cloneItinerary(id, payload = {}) {
    return apiClient.post(`/trip-planner/itineraries/${id}/clone`, payload);
  },

  // Tab Chi tiêu (Group Expense Tracker)
  async listExpenses(id) {
    return apiClient.get(`/trip-planner/itineraries/${id}/expenses`);
  },

  async updateMembers(id, members) {
    return apiClient.put(`/trip-planner/itineraries/${id}/members`, { members });
  },

  async addExpense(id, payload) {
    return apiClient.post(`/trip-planner/itineraries/${id}/expenses`, payload);
  },

  async updateExpense(id, expenseId, payload) {
    return apiClient.put(`/trip-planner/itineraries/${id}/expenses/${expenseId}`, payload);
  },

  async deleteExpense(id, expenseId) {
    return apiClient.delete(`/trip-planner/itineraries/${id}/expenses/${expenseId}`);
  },
};

export default tripPlannerApi;
