import { getIO } from "../config/socket.js";
import * as collabService from "../services/collab.service.js";
import {
  closeRoomSockets,
  evictActorFromRoom,
} from "../services/collabSocket.service.js";

const getIOSafe = () => {
  try {
    return getIO();
  } catch {
    return null;
  }
};

export const listRooms = async (req, res, next) => {
  try {
    const rooms = await collabService.listRoomsForActor(req.actor);
    return res.json({
      success: true,
      rooms,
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

export const createRoom = async (req, res, next) => {
  try {
    const room = await collabService.createCollabRoom(req.actor, req.body);
    return res.status(201).json({ success: true, room });
  } catch (err) {
    return next(err);
  }
};

export const ensureProjectRoom = async (req, res, next) => {
  try {
    const room = await collabService.ensureProjectCollabRoom(
      req.params.projectId,
      req.actor,
    );
    return res.json({ success: true, room });
  } catch (err) {
    return next(err);
  }
};

export const getRoom = async (req, res, next) => {
  try {
    const data = await collabService.getRoomDetails(
      req.params.roomId,
      req.actor,
    );
    return res.json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
};

export const joinRoom = async (req, res, next) => {
  try {
    const data = await collabService.joinRoom(req.params.roomId, req.actor);
    return res.json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
};

export const leaveRoom = async (req, res, next) => {
  try {
    const result = await collabService.leaveRoom(req.params.roomId, req.actor);
    return res.json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
};

export const closeRoom = async (req, res, next) => {
  try {
    const result = await collabService.closeCollabRoom(
      req.params.roomId,
      req.actor,
    );
    closeRoomSockets(getIOSafe(), req.params.roomId);
    return res.json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
};

export const removeParticipant = async (req, res, next) => {
  try {
    const targetActorKey = decodeURIComponent(req.params.actorKey);
    const result = await collabService.removeParticipant(
      req.params.roomId,
      targetActorKey,
      req.actor,
    );
    evictActorFromRoom(getIOSafe(), req.params.roomId, targetActorKey);
    return res.json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
};

export const executeCode = async (req, res, next) => {
  try {
    const data = await collabService.executeRoomCode(
      req.params.roomId,
      req.actor,
      req.body,
    );
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
};

export const getMessages = async (req, res, next) => {
  try {
    const messages = await collabService.getRoomMessages(
      req.params.roomId,
      req.actor,
      { limit: req.query.limit, before: req.query.before },
    );
    return res.json({ success: true, messages });
  } catch (err) {
    return next(err);
  }
};

export const createInvitation = async (req, res, next) => {
  try {
    const result = await collabService.createRoomInvitation(
      req.params.roomId,
      req.actor,
      req.body,
    );
    return res.status(201).json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
};

export const listInvitations = async (req, res, next) => {
  try {
    const invitations = await collabService.listRoomInvitations(
      req.params.roomId,
      req.actor,
    );
    return res.json({ success: true, invitations });
  } catch (err) {
    return next(err);
  }
};

export const revokeInvitation = async (req, res, next) => {
  try {
    const invitation = await collabService.revokeRoomInvitation(
      req.params.roomId,
      req.params.invitationId,
      req.actor,
    );
    return res.json({ success: true, invitation });
  } catch (err) {
    return next(err);
  }
};

export const listPendingInvitations = async (req, res, next) => {
  try {
    const invitations = await collabService.listPendingInvitationsForActor(
      req.actor,
    );
    return res.json({ success: true, invitations });
  } catch (err) {
    return next(err);
  }
};

export const previewInvitation = async (req, res, next) => {
  try {
    const invitation = await collabService.getInvitationPreview(
      req.params.token,
      req.actor,
    );
    return res.json({ success: true, invitation });
  } catch (err) {
    return next(err);
  }
};

export const acceptInvitation = async (req, res, next) => {
  try {
    const data = await collabService.acceptRoomInvitation(
      req.params.token,
      req.actor,
    );
    return res.json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
};

export const acceptInvitationById = async (req, res, next) => {
  try {
    const data = await collabService.acceptRoomInvitationById(
      req.params.invitationId,
      req.actor,
    );
    return res.json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
};

export const rejectInvitationById = async (req, res, next) => {
  try {
    const invitation = await collabService.rejectRoomInvitationById(
      req.params.invitationId,
      req.actor,
    );
    return res.json({ success: true, invitation });
  } catch (err) {
    return next(err);
  }
};
