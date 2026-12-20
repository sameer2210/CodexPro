import Message from "../models/message.model.js";

class MessageService {
  async getProjectMessages(teamName, projectId, options = {}) {
    const { limit = 100, before, after } = options;

    const query = { teamName, projectId };

    if (before) query.createdAt = { $lt: new Date(before) };
    if (after) query.createdAt = { $gt: new Date(after) };

    return await Message.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .select("-__v")
      .lean();
  }

  async createMessage(data) {
    const safeClientId =
      typeof data.clientMessageId === "string" && data.clientMessageId.trim()
        ? data.clientMessageId.trim().slice(0, 64)
        : undefined;

    if (safeClientId) {
      const existing = await Message.findOne({
        projectId: data.projectId,
        username: data.username,
        clientMessageId: safeClientId,
      }).lean();
      if (existing) return existing;
    }

    const message = new Message({
      projectId: data.projectId,
      teamName: data.teamName,
      username: data.username,
      message: data.message,
      type: data.type || "user",
      ...(safeClientId ? { clientMessageId: safeClientId } : {}),
    });

    try {
      await message.save();
      return message.toObject();
    } catch (err) {
      if (err?.code === 11000 && safeClientId) {
        const dup = await Message.findOne({
          projectId: data.projectId,
          username: data.username,
          clientMessageId: safeClientId,
        }).lean();
        if (dup) return dup;
      }
      throw err;
    }
  }

  async createSystemMessage(teamName, projectId, text) {
    return await this.createMessage({
      teamName,
      projectId,
      username: "System",
      message: text,
      type: "system",
    });
  }

  async deleteProjectMessages(projectId) {
    return await Message.deleteMany({ projectId });
  }

  async getUnreadCount(teamName, projectId, since) {
    const parsedSince = new Date(since);
    if (!since || Number.isNaN(parsedSince.getTime())) {
      return 0;
    }
    return await Message.countDocuments({
      teamName,
      projectId,
      createdAt: { $gt: parsedSince },
    });
  }
}

export default new MessageService();
