import api from "../api/config";

export const collabApi = {
  listRooms: () => api.get("/collab/rooms").then((r) => r.data),
  createRoom: (payload) => api.post("/collab/rooms", payload).then((r) => r.data),
  ensureProjectRoom: (projectId) =>
    api.post(`/collab/projects/${projectId}/room`).then((r) => r.data),
  getRoom: (roomId) => api.get(`/collab/rooms/${roomId}`).then((r) => r.data),
  joinRoom: (roomId) => api.post(`/collab/rooms/${roomId}/join`).then((r) => r.data),
  leaveRoom: (roomId) => api.post(`/collab/rooms/${roomId}/leave`).then((r) => r.data),
  closeRoom: (roomId) => api.post(`/collab/rooms/${roomId}/close`).then((r) => r.data),
  removeParticipant: (roomId, actorKey) =>
    api
      .post(`/collab/rooms/${roomId}/participants/${encodeURIComponent(actorKey)}/remove`)
      .then((r) => r.data),
  executeCode: (roomId, payload) =>
    api.post(`/collab/rooms/${roomId}/execute`, payload).then((r) => r.data),
  getMessages: (roomId, params) =>
    api.get(`/collab/rooms/${roomId}/messages`, { params }).then((r) => r.data),
  createInvitation: (roomId, payload) =>
    api.post(`/collab/rooms/${roomId}/invitations`, payload).then((r) => r.data),
  listInvitations: (roomId) =>
    api.get(`/collab/rooms/${roomId}/invitations`).then((r) => r.data),
  revokeInvitation: (roomId, invitationId) =>
    api
      .delete(`/collab/rooms/${roomId}/invitations/${invitationId}`)
      .then((r) => r.data),
  listPendingInvitations: () =>
    api.get("/collab/invitations/pending").then((r) => r.data),
  previewInvitation: (token) =>
    api.get(`/collab/invitations/${token}`).then((r) => r.data),
  acceptInvitation: (token) =>
    api.post(`/collab/invitations/${token}/accept`).then((r) => r.data),
  acceptInvitationById: (invitationId) =>
    api.post(`/collab/invitations/id/${invitationId}/accept`).then((r) => r.data),
  rejectInvitationById: (invitationId) =>
    api.post(`/collab/invitations/id/${invitationId}/reject`).then((r) => r.data),

  // Individual Friendships
  listFriends: () => api.get("/friends").then((r) => r.data),
  searchUsers: (q) =>
    api.get("/friends/search", { params: { q } }).then((r) => r.data),
  discoverUsers: (params) =>
    api.get("/friends/discover", { params }).then((r) => r.data),
  sendFriendRequest: (recipientId) =>
    api.post("/friends/request", { recipientId }).then((r) => r.data),
  acceptFriendRequest: (friendshipId) =>
    api.post(`/friends/${friendshipId}/accept`).then((r) => r.data),
  rejectFriendRequest: (friendshipId) =>
    api.post(`/friends/${friendshipId}/reject`).then((r) => r.data),
  blockUser: (friendshipId) =>
    api.post(`/friends/${friendshipId}/block`).then((r) => r.data),
  removeFriend: (friendshipId) =>
    api.delete(`/friends/${friendshipId}`).then((r) => r.data),
};

export default collabApi;
