import { messageRepository } from "../repositories/messageRepository.js";
import { ApiError } from "../utils/apiError.js";

export const messageService = {
  async send(senderId, receiverId, content) {
    if (!content || !content.trim()) {
      throw new ApiError(400, "Message content cannot be empty");
    }
    if (senderId === receiverId) {
      throw new ApiError(400, "Cannot send message to yourself");
    }
    return messageRepository.send(senderId, receiverId, content.trim());
  },

  async getConversation(userId, otherUserId) {
    await messageRepository.markConversationRead(userId, otherUserId);
    return messageRepository.getConversation(userId, otherUserId);
  },

  async getConversationList(userId) {
    return messageRepository.getConversationList(userId);
  },

  async getTotalUnread(userId) {
    return messageRepository.getTotalUnread(userId);
  },

  async getAllUsers(excludeUserId) {
    return messageRepository.getAllUsers(excludeUserId);
  },
};