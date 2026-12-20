import { getIO } from "../config/socket.js";
import * as chatService from "../services/chat.service.js";
import {
  archiveChatRoomSockets,
  broadcastChatMessage,
  evictChatMemberSockets,
} from "../socket/handlers/chat.handler.js";

const getIOSafe = () => {
  try {
    return getIO();
  } catch {
    return null;
  }
};

export const listConversations = async (req, res, next) => {
  try {
    const conversations = await chatService.listConversations(req.actor);
    return res.json({
      success: true,
      conversations,
      actor: {
        actorKey: req.actor.actorKey,
        actorType: req.actor.actorType,
        displayName: req.actor.displayName,
        isAdmin: Boolean(req.actor.isAdmin),
        teamName: req.actor.teamName || null,
      },
    });
  } catch (err) {
    return next(err);
  }
};

export const createDirectConversation = async (req, res, next) => {
  try {
    const conversation = await chatService.createDirectConversation(
      req.actor,
      req.body?.targetUserId,
    );
    return res.status(201).json({ success: true, conversation });
  } catch (err) {
    return next(err);
  }
};

export const createGroupConversation = async (req, res, next) => {
  try {
    const conversation = await chatService.createGroupConversation(
      req.actor,
      req.body,
    );
    return res.status(201).json({ success: true, conversation });
  } catch (err) {
    return next(err);
  }
};

export const addMember = async (req, res, next) => {
  try {
    const conversation = await chatService.addGroupMember(
      req.params.conversationId,
      req.actor,
      req.body,
    );
    return res.json({ success: true, conversation });
  } catch (err) {
    return next(err);
  }
};

export const removeMember = async (req, res, next) => {
  try {
    const targetActorKey = decodeURIComponent(req.params.actorKey);
    const result = await chatService.removeGroupMember(
      req.params.conversationId,
      req.actor,
      targetActorKey,
    );
    evictChatMemberSockets(
      getIOSafe(),
      req.params.conversationId,
      targetActorKey,
    );
    return res.json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
};

export const archiveConversation = async (req, res, next) => {
  try {
    const result = await chatService.archiveConversation(
      req.params.conversationId,
      req.actor,
    );
    archiveChatRoomSockets(getIOSafe(), req.params.conversationId);
    return res.json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
};

export const getMessages = async (req, res, next) => {
  try {
    const messages = await chatService.getMessages(
      req.params.conversationId,
      req.actor,
      {
        limit: req.query.limit,
        beforeSeq: req.query.beforeSeq,
        afterSeq: req.query.afterSeq,
      },
    );
    return res.json({ success: true, messages });
  } catch (err) {
    return next(err);
  }
};

export const sendMessage = async (req, res, next) => {
  try {
    const { message, duplicate } = await chatService.sendMessage(
      req.params.conversationId,
      req.actor,
      req.body,
    );
    if (!duplicate) {
      await broadcastChatMessage(
        getIOSafe(),
        req.params.conversationId,
        message,
        req.actor.actorKey,
      );
    }
    return res.status(duplicate ? 200 : 201).json({
      success: true,
      message,
      duplicate,
    });
  } catch (err) {
    return next(err);
  }
};

export const markRead = async (req, res, next) => {
  try {
    const receipt = await chatService.updateReceipt(
      req.params.conversationId,
      req.actor,
      "read",
      req.body?.seq,
    );
    const io = getIOSafe();
    io?.to(`chat:${req.params.conversationId}`).emit("chat:receipt", receipt);
    return res.json({ success: true, receipt });
  } catch (err) {
    return next(err);
  }
};

export const markDelivered = async (req, res, next) => {
  try {
    const receipt = await chatService.updateReceipt(
      req.params.conversationId,
      req.actor,
      "delivered",
      req.body?.seq,
    );
    const io = getIOSafe();
    io?.to(`chat:${req.params.conversationId}`).emit("chat:receipt", receipt);
    return res.json({ success: true, receipt });
  } catch (err) {
    return next(err);
  }
};
