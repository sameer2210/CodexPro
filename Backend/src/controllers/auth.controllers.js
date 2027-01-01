import authService from "../services/auth.service.js";
import validator from "validator";
import jwt from "jsonwebtoken";
import sessionStore from "../common/utils/sessionStore.js";
import { getIOSafe } from "../socket/index.js";
import { disconnectSocketsByToken } from "../socket/socketAuth.middleware.js";
import { validateStrongPassword } from "../middlewares/validate.js";

class AuthController {
  // Register new team workspace
  async register(req, res) {
    try {
      const { teamName, adminName, adminEmail, username, password } = req.body;
      const resolvedName = (adminName || username || "").trim();

      if (!teamName || !resolvedName || !password) {
        return res.status(400).json({
          success: false,
          message: "Team name, admin name, and password are required",
        });
      }

      if (teamName.trim().length < 3) {
        return res.status(400).json({
          success: false,
          message: "Team name must be at least 3 characters long",
        });
      }

      if (resolvedName.length < 2) {
        return res.status(400).json({
          success: false,
          message: "Username must be at least 2 characters long",
        });
      }

      if (adminEmail && !validator.isEmail(String(adminEmail).trim())) {
        return res.status(400).json({
          success: false,
          message: "Invalid admin email format",
        });
      }

      const passwordError = validateStrongPassword(password);
      if (passwordError) {
        return res.status(400).json({
          success: false,
          message: passwordError,
        });
      }

      const result = await authService.registerTeam({
        teamName,
        adminName: resolvedName,
        adminEmail: adminEmail ? String(adminEmail).trim().toLowerCase() : null,
        password,
      });

      res.status(201).json({
        success: true,
        message: result.message,
        teamName: result.teamName,
        adminName: result.adminName,
        adminEmail: result.adminEmail,
      });
    } catch (error) {
      console.error("Registration error:", error.message);
      res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  }

  // Login user (supports email or username)
  async login(req, res) {
    try {
      const { teamName, email, username, password } = req.body;
      const identifier = (email || username || "").trim();

      if (!teamName || !identifier || !password) {
        return res.status(400).json({
          success: false,
          message: "Team name, email or username, and password are required",
        });
      }

      const result = await authService.loginUser(teamName, identifier, password);

      res.json({
        success: true,
        message: "Login successful",
        token: result.token,
        user: result.user,
      });
    } catch (error) {
      console.error("Login error:", error.message);
      res.status(401).json({
        success: false,
        message: error.message,
      });
    }
  }

  // Google Sign-In / Sign-Up for Team Workspace
  async googleAuth(req, res) {
    try {
      const { credential, teamName, action } = req.body;
      const result = await authService.googleAuthTeam({
        credential,
        teamName,
        action: action === "register" ? "register" : "login",
      });

      res.status(200).json({
        success: true,
        message: "Google workspace authentication successful",
        token: result.token,
        user: result.user,
      });
    } catch (error) {
      res.status(error.statusCode || 401).json({
        success: false,
        message: error.message || "Google workspace authentication failed",
      });
    }
  }

  // Create shareable workspace invitation (Admin only)
  async createInvitation(req, res) {
    try {
      const { teamName } = req.params;
      const { inviteeEmail, role } = req.body;

      if (inviteeEmail && !validator.isEmail(String(inviteeEmail).trim())) {
        return res.status(400).json({
          success: false,
          message: "Invalid invitee email format",
        });
      }

      const { invitation, rawToken } = await authService.createInvitation({
        teamName,
        inviterUsername: req.user.username,
        inviterId: req.user.memberId || null,
        inviteeEmail,
        role: role || "member",
      });

      const frontendBase =
        process.env.FRONTEND_URLS?.split(",")[0]?.trim() ||
        "http://localhost:5173";
      const inviteUrl = `${frontendBase.replace(/\/+$/, "")}/invite/${rawToken}`;

      res.status(201).json({
        success: true,
        message: "Invitation created successfully",
        invitation,
        inviteToken: rawToken,
        inviteUrl,
      });
    } catch (error) {
      res.status(error.statusCode || 400).json({
        success: false,
        message: error.message,
      });
    }
  }

  // List workspace invitations (Admin only)
  async listInvitations(req, res) {
    try {
      const { teamName } = req.params;
      const invitations = await authService.listInvitations(teamName);
      res.json({
        success: true,
        invitations,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  // Revoke workspace invitation (Admin only)
  async revokeInvitation(req, res) {
    try {
      const { teamName, invitationId } = req.params;
      const result = await authService.revokeInvitation(teamName, invitationId);
      res.json({
        success: true,
        message: "Invitation revoked successfully",
        invitation: result,
      });
    } catch (error) {
      res.status(error.statusCode || 400).json({
        success: false,
        message: error.message,
      });
    }
  }

  // Preview invitation (Public)
  async getInvitationPreview(req, res) {
    try {
      const { token } = req.params;
      const invitation = await authService.getInvitationPreview(token);
      res.json({
        success: true,
        invitation,
      });
    } catch (error) {
      res.status(error.statusCode || 404).json({
        success: false,
        message: error.message,
      });
    }
  }

  // Accept invitation (Public)
  async acceptInvitation(req, res) {
    try {
      const { token } = req.params;
      const { name, email } = req.body;

      if (!name || !email || !validator.isEmail(String(email).trim())) {
        return res.status(400).json({
          success: false,
          message: "Valid name and email are required to accept an invitation",
        });
      }

      const result = await authService.acceptInvitation({
        rawToken: token,
        name,
        email,
      });

      res.status(200).json({
        success: true,
        message: "Invitation accepted successfully",
        token: result.token,
        user: result.user,
      });
    } catch (error) {
      res.status(error.statusCode || 400).json({
        success: false,
        message: error.message,
      });
    }
  }

  // Get team members
  async getTeamMembers(req, res) {
    try {
      const { teamName } = req.params;
      if (!teamName) {
        return res.status(400).json({
          success: false,
          message: "Team name is required",
        });
      }
      const result = await authService.getTeamMembers(teamName);
      res.json({
        success: true,
        teamName: result.teamName,
        adminName: result.adminName,
        members: result.members,
        totalMembers: result.totalMembers,
      });
    } catch (error) {
      console.error("Get team members error:", error.message);
      res.status(404).json({
        success: false,
        message: error.message,
      });
    }
  }

  // Update member activity
  async updateMemberActivity(req, res) {
    try {
      const { teamName, username } = req.params;
      const { isActive } = req.body;

      const paramTeam = teamName.toLowerCase();
      const paramUser = username.toLowerCase();

      if (
        req.user.teamName.toLowerCase() !== paramTeam ||
        req.user.username.toLowerCase() !== paramUser
      ) {
        return res.status(403).json({
          success: false,
          message: "Access denied",
        });
      }

      const result = await authService.updateMemberActivity(
        paramTeam,
        paramUser,
        isActive,
      );

      res.json({
        success: true,
        message: result.message,
      });
    } catch (error) {
      console.error("Update member activity error:", error.message);
      res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  }

  // Verify token
  async verifyToken(req, res) {
    try {
      res.json({
        success: true,
        user: {
          teamName: req.user.teamName,
          username: req.user.username,
          isAdmin: req.user.isAdmin,
        },
      });
    } catch (error) {
      console.error("Token verification error:", error.message);
      res.status(401).json({
        success: false,
        message: "Token verification failed",
      });
    }
  }

  // Logout
  async logout(req, res) {
    try {
      const { teamName, username } = req.user;
      await authService.updateMemberActivity(teamName, username, false);
      const token =
        req.headers.authorization?.startsWith("Bearer ")
          ? req.headers.authorization.slice(7)
          : req.cookies?.codex_token || null;
      if (token) {
        const payload = jwt.decode(token);
        const ttlSeconds = payload?.exp
          ? Math.max(payload.exp - Math.floor(Date.now() / 1000), 60)
          : 604800;
        await sessionStore.blockToken(token, ttlSeconds, null);
        disconnectSocketsByToken(getIOSafe(), token);
      }
      res.json({
        success: true,
        message: "Logged out successfully",
      });
    } catch (error) {
      console.error("Logout error:", error.message);
      res.json({
        success: true,
        message: "Logged out successfully",
      });
    }
  }

  async getTeamMessages(req, res) {
    try {
      const { teamName } = req.params;
      const result = await authService.getTeamMessages(teamName);
      res.json(result);
    } catch (error) {
      console.error("Get messages error:", error.message);
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }
}

export default new AuthController();
