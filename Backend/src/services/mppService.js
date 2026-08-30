import { mppRepository } from "../repositories/mppRepository.js";
import { ApiError } from "../utils/apiError.js";

export const mppService = {
  async getStatus() {
    const allocation = await mppRepository.getAllocation();
    const total = allocation ? parseFloat(allocation.total_amount) : 0;
    const spent = await mppRepository.getApprovedMppSpent();
    return { total, spent, remaining: total - spent, updatedAt: allocation?.updated_at || null };
  },

  async setAllocation(user, totalAmount) {
    if (!user.permissions?.includes("MPP_VERIFICATION_CHECKS")) {
      throw new ApiError(403, "You do not have permission to set MPP allocation");
    }
    const amount = parseFloat(totalAmount);
    if (isNaN(amount) || amount < 0) {
      throw new ApiError(400, "Invalid amount");
    }
    return mppRepository.setAllocation(amount, user.id);
  },
};
