export const purchaseRequestService = {
  async generatePurchaseRequest(user, requestId, payload) {
    const request = await requestRepository.findById(requestId);
    if (!request) {
      throw new ApiError(404, "Request not found");
    }

    if (user.role !== USER_ROLES.SUPPLY_BRANCH && 
        (user.role !== USER_ROLES.REQUESTING_OFFICER && request.requester_id !== user.id)) {
      throw new ApiError(403, "Unauthorized to generate purchase request");
    }

    const items = request.items && request.items.length > 0 
      ? request.items 
      : [{
          item_name: request.item_name,
          quantity: request.quantity,
          estimated_cost: request.estimated_cost,
          item_description: request.item_description,
          technical_specifications: request.technical_specifications,
          item_type: request.item_type,
        }];

    return {
      requestId: request.request_id,
      requestedBy: request.requested_by_name,
      department: request.department,
      fundingSource: request.funding_source,
      submittedDate: request.created_at,
      requiredDate: request.required_date,
      items: items,
      totalEstimatedCost: items.reduce((sum, item) => sum + (Number(item.estimated_cost) || 0), 0),
      totalQuantity: items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0),
    };
  },
};