import messageService from "../services/message.service.js";
import logger from "../utils/logger.js";

export const getProjectMessages = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { limit, before, after } = req.query;
    const { teamName } = req.user;

    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 100));
    const messages = await messageService.getProjectMessages(
      teamName,
      projectId,
      {
        limit: safeLimit,
        before,
        after,
      },
    );

    res.json({
      success: true,
      data: messages.reverse(), // Return in chronological order
      count: messages.length,
    });
  } catch (error) {
    logger.error({ err: error, requestId: req?.id }, "Get messages error");
    res.status(500).json({
      success: false,
      message: "Failed to fetch messages",
    });
  }
};

export const getUnreadCount = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { since } = req.query;
    const { teamName } = req.user;

    const count = await messageService.getUnreadCount(
      teamName,
      projectId,
      since,
    );

    res.json({
      success: true,
      count,
    });
  } catch (error) {
    logger.error({ err: error, requestId: req?.id }, "Get unread count error");
    res.status(500).json({
      success: false,
      message: "Failed to get unread count",
    });
  }
};
