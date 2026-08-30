import api from "./client";

export const mppEndpoints = {
  getStatus: () => api.get("/mpp/status"),
  setAllocation: (totalAmount) => api.post("/mpp/allocation", { totalAmount }),
};