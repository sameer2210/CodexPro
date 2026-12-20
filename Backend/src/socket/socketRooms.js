class SocketRoomManager {
  constructor() {
    this.connections = new Map();
    this.userSockets = new Map();
    this.projectRooms = new Map();
  }

  addConnection(socketId, userData) {
    this.connections.set(socketId, userData);
    const key = `${userData.teamName}-${userData.username}`;
    const existing = this.userSockets.get(key);
    if (existing) {
      existing.add(socketId);
    } else {
      this.userSockets.set(key, new Set([socketId]));
    }
  }

  removeConnection(socketId) {
    const userData = this.connections.get(socketId);
    if (userData) {
      const key = `${userData.teamName}-${userData.username}`;
      const sockets = this.userSockets.get(key);
      if (sockets) {
        sockets.delete(socketId);
        if (sockets.size === 0) {
          this.userSockets.delete(key);
        }
      }
      this.connections.delete(socketId);
    }
  }

  updateCurrentProject(socketId, projectId) {
    const userData = this.connections.get(socketId);
    if (userData) {
      userData.currentProjectId = projectId;
    }
  }

  getProjectRoomId(teamName, projectId) {
    return `project:${teamName}:${projectId}`;
  }

  getTeamRoomId(teamName) {
    return `team:${teamName}`;
  }

  getChatRoomId(conversationId) {
    return `chat:${conversationId}`;
  }

  getUserSocketId(teamName, username) {
    const sockets = this.userSockets.get(`${teamName}-${username}`);
    if (!sockets || sockets.size === 0) return undefined;
    return sockets.values().next().value;
  }

  hasUserConnection(teamName, username) {
    const sockets = this.userSockets.get(`${teamName}-${username}`);
    return !!sockets && sockets.size > 0;
  }

  getConnection(socketId) {
    return this.connections.get(socketId);
  }

  getProjectUsers(teamName, projectId) {
    const users = new Set();
    for (const userData of this.connections.values()) {
      if (
        userData.teamName === teamName &&
        userData.currentProjectId === projectId
      ) {
        users.add(userData.username);
      }
    }
    return Array.from(users);
  }
}

export const roomManager = new SocketRoomManager();
export default roomManager;
