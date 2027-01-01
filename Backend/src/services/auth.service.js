import bcrypt from "bcryptjs";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import config from "../config/config.js";
import Message from "../models/message.model.js";
import Team from "../models/team.model.js";
import TeamInvitation from "../modules/teams/models/teamInvitation.model.js";

const getGoogleClient = () => {
  const clientId = config.GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return null;
  return new OAuth2Client(clientId);
};

const hashInviteToken = (rawToken) =>
  crypto.createHash("sha256").update(String(rawToken)).digest("hex");

class AuthService {
  constructor() {
    this.jwtSecret = config.JWT_SECRET;
    this.saltRounds = process.env.NODE_ENV === "test" ? 4 : 12;
  }

  async hashPassword(password) {
    return await bcrypt.hash(password, this.saltRounds);
  }

  async comparePassword(password, hashedPassword) {
    return await bcrypt.compare(password, hashedPassword);
  }

  generateToken(payload) {
    return jwt.sign(payload, this.jwtSecret, {
      algorithm: "HS256",
      expiresIn: "24h",
    });
  }

  verifyToken(token) {
    try {
      return jwt.verify(token, this.jwtSecret, { algorithms: ["HS256"] });
    } catch {
      throw new Error("Invalid token");
    }
  }

  /**
   * Register a new Team Workspace.
   * Supports both ({ teamName, adminName, adminEmail, password }) and legacy (teamName, username, password).
   */
  async registerTeam(teamNameOrOptions, usernameArg, passwordArg) {
    try {
      const options =
        typeof teamNameOrOptions === "object" && teamNameOrOptions !== null
          ? teamNameOrOptions
          : {
              teamName: teamNameOrOptions,
              username: usernameArg,
              password: passwordArg,
            };

      const normalizedTeamName = String(options.teamName || "")
        .trim()
        .toLowerCase();
      const displayName = String(
        options.adminName || options.username || "",
      ).trim();
      const normalizedEmail = options.adminEmail
        ? String(options.adminEmail).trim().toLowerCase()
        : null;
      const password = options.password;

      const existingTeam = await Team.findOne({ teamName: normalizedTeamName });
      if (existingTeam) {
        throw new Error("Team name already exists");
      }

      const hashedPassword = await this.hashPassword(password);

      const newTeam = new Team({
        teamName: normalizedTeamName,
        adminName: displayName,
        adminEmail: normalizedEmail,
        password: hashedPassword,
        members: [
          {
            username: displayName,
            adminName: displayName,
            email: normalizedEmail,
            isAdmin: true,
            role: "admin",
            joinedAt: new Date(),
            lastLogin: new Date(),
            isActive: true,
          },
        ],
      });

      await newTeam.save();

      return {
        success: true,
        teamName: newTeam.teamName,
        adminName: newTeam.adminName,
        adminEmail: newTeam.adminEmail,
        message: "Team created successfully",
      };
    } catch (error) {
      throw new Error(error.message || "Registration failed");
    }
  }

  /**
   * Login member or admin by email or username.
   */
  async loginUser(teamName, identifier, password) {
    try {
      const normalizedTeam = String(teamName || "")
        .trim()
        .toLowerCase();
      const team = await Team.findOne({ teamName: normalizedTeam });
      if (!team) {
        throw new Error("Invalid team credentials");
      }

      if (!team.password) {
        throw new Error(
          "This workspace uses Google Sign-In. Please continue with Google.",
        );
      }

      const isPasswordValid = await this.comparePassword(
        password,
        team.password,
      );
      if (!isPasswordValid) {
        throw new Error("Invalid team credentials");
      }

      const normalizedIdentifier = String(identifier || "")
        .trim()
        .toLowerCase();
      let member = team.members.find(
        (m) =>
          m.email?.toLowerCase() === normalizedIdentifier ||
          m.username?.toLowerCase() === normalizedIdentifier,
      );

      if (!member) {
        await team.addMember(identifier, false);
        member = team.members.find(
          (m) => m.username?.toLowerCase() === normalizedIdentifier,
        );
      } else {
        member.lastLogin = new Date();
        member.isActive = true;
        await team.save();
      }

      const role = member.role || (member.isAdmin ? "admin" : "member");
      const token = this.generateToken({
        teamName: team.teamName,
        username: member.username,
        adminName: member.adminName || member.username,
        email: member.email || null,
        isAdmin: member.isAdmin,
        role,
        memberId: member._id,
      });

      return {
        success: true,
        token,
        user: {
          teamName: team.teamName,
          username: member.username,
          adminName: member.adminName || member.username,
          email: member.email || null,
          isAdmin: member.isAdmin,
          role,
          lastLogin: member.lastLogin,
        },
      };
    } catch (error) {
      throw new Error(error.message || "Login failed");
    }
  }

  /**
   * Google OAuth for Team Workspace Admins & Members.
   */
  async googleAuthTeam({ credential, teamName, action = "login" }) {
    const clientId = config.GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      const err = new Error("Google Sign-In is not configured on the server");
      err.statusCode = 503;
      throw err;
    }
    if (!credential || typeof credential !== "string") {
      const err = new Error("Google ID token credential is required");
      err.statusCode = 400;
      throw err;
    }

    const client = getGoogleClient();
    let payload;
    try {
      const ticket = await client.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch (e) {
      const err = new Error("Invalid or expired Google credential");
      err.statusCode = 401;
      throw err;
    }

    const allowedIssuers = [
      "accounts.google.com",
      "https://accounts.google.com",
    ];
    if (!allowedIssuers.includes(payload?.iss)) {
      const err = new Error("Invalid Google token issuer");
      err.statusCode = 401;
      throw err;
    }

    const sub = payload?.sub;
    const email = payload?.email ? String(payload.email).toLowerCase() : null;
    const emailVerified = payload?.email_verified === true;
    if (!sub || !email) {
      const err = new Error("Google token missing subject or email");
      err.statusCode = 401;
      throw err;
    }
    if (!emailVerified) {
      const err = new Error("Google email is not verified");
      err.statusCode = 403;
      throw err;
    }

    const displayName =
      (payload.name || payload.given_name || email.split("@")[0]).trim();
    const normalizedTeamName = teamName
      ? String(teamName).trim().toLowerCase()
      : null;

    if (action === "register") {
      if (!normalizedTeamName || normalizedTeamName.length < 3) {
        const err = new Error(
          "Team name must be at least 3 characters long",
        );
        err.statusCode = 400;
        throw err;
      }

      const existingTeam = await Team.findOne({ teamName: normalizedTeamName });
      if (existingTeam) {
        const err = new Error("Team name already exists");
        err.statusCode = 409;
        throw err;
      }

      const newTeam = new Team({
        teamName: normalizedTeamName,
        adminName: displayName,
        adminEmail: email,
        members: [
          {
            username: displayName,
            adminName: displayName,
            email,
            googleId: sub,
            isAdmin: true,
            role: "admin",
            joinedAt: new Date(),
            lastLogin: new Date(),
            isActive: true,
          },
        ],
      });
      await newTeam.save();

      const member = newTeam.members[0];
      const token = this.generateToken({
        teamName: newTeam.teamName,
        username: member.username,
        adminName: member.adminName,
        email: member.email,
        isAdmin: true,
        role: "admin",
        memberId: member._id,
      });

      return {
        success: true,
        token,
        user: {
          teamName: newTeam.teamName,
          username: member.username,
          adminName: member.adminName,
          email: member.email,
          isAdmin: true,
          role: "admin",
        },
      };
    }

    // action === "login"
    let team = null;
    let member = null;

    if (normalizedTeamName) {
      team = await Team.findOne({ teamName: normalizedTeamName });
      if (!team) {
        const err = new Error("Workspace not found");
        err.statusCode = 404;
        throw err;
      }
      member = team.members.find((m) => m.googleId === sub);
      if (!member) {
        const collision = team.members.find(
          (m) => m.email?.toLowerCase() === email && !m.googleId,
        );
        if (collision) {
          const err = new Error(
            "An account with this email already exists in this workspace. Sign in with your team password.",
          );
          err.statusCode = 409;
          throw err;
        }
        const err = new Error(
          "No Google-linked member found in this workspace",
        );
        err.statusCode = 401;
        throw err;
      }
    } else {
      team = await Team.findOne({ "members.googleId": sub });
      if (!team) {
        const collisionTeam = await Team.findOne({
          $or: [{ adminEmail: email }, { "members.email": email }],
        });
        if (collisionTeam) {
          const err = new Error(
            "A password-based workspace exists for this email. Sign in with your team password.",
          );
          err.statusCode = 409;
          throw err;
        }
        const err = new Error(
          "No Google-linked Team Workspace found. Please create a workspace first.",
        );
        err.statusCode = 404;
        throw err;
      }
      member = team.members.find((m) => m.googleId === sub);
    }

    member.lastLogin = new Date();
    member.isActive = true;
    await team.save();

    const role = member.role || (member.isAdmin ? "admin" : "member");
    const token = this.generateToken({
      teamName: team.teamName,
      username: member.username,
      adminName: member.adminName || member.username,
      email: member.email || email,
      isAdmin: member.isAdmin,
      role,
      memberId: member._id,
    });

    return {
      success: true,
      token,
      user: {
        teamName: team.teamName,
        username: member.username,
        adminName: member.adminName || member.username,
        email: member.email || email,
        isAdmin: member.isAdmin,
        role,
        lastLogin: member.lastLogin,
      },
    };
  }

  /**
   * Create a shareable invitation link (admin-only). Never grants admin role.
   */
  async createInvitation({
    teamName,
    inviterUsername,
    inviterId = null,
    inviteeEmail = null,
    role = "member",
    expiresInDays = 7,
  }) {
    const normalizedTeam = String(teamName || "")
      .trim()
      .toLowerCase();
    const team = await Team.findOne({ teamName: normalizedTeam });
    if (!team) {
      const err = new Error("Team not found");
      err.statusCode = 404;
      throw err;
    }

    if (!["member", "moderator"].includes(role)) {
      const err = new Error(
        "Invalid role. Invitations can only grant 'member' or 'moderator' role.",
      );
      err.statusCode = 400;
      throw err;
    }

    const normalizedInvitee = inviteeEmail
      ? String(inviteeEmail).trim().toLowerCase()
      : null;

    if (normalizedInvitee) {
      const existingPending = await TeamInvitation.findOne({
        teamId: team._id,
        inviteeEmail: normalizedInvitee,
        status: "pending",
        expiresAt: { $gt: new Date() },
      });
      if (existingPending) {
        const err = new Error(
          "An active invitation already exists for this email.",
        );
        err.statusCode = 409;
        throw err;
      }
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = hashInviteToken(rawToken);
    const expiresAt = new Date(
      Date.now() + expiresInDays * 24 * 60 * 60 * 1000,
    );

    const invitation = await TeamInvitation.create({
      teamId: team._id,
      teamName: team.teamName,
      inviterId,
      inviterName: inviterUsername || team.adminName || "Admin",
      inviteeEmail: normalizedInvitee,
      role,
      status: "pending",
      tokenHash,
      expiresAt,
    });

    return {
      invitation: {
        _id: invitation._id,
        teamName: invitation.teamName,
        inviterName: invitation.inviterName,
        inviteeEmail: invitation.inviteeEmail,
        role: invitation.role,
        status: invitation.status,
        expiresAt: invitation.expiresAt,
        createdAt: invitation.createdAt,
      },
      rawToken,
    };
  }

  async listInvitations(teamName) {
    const normalizedTeam = String(teamName || "")
      .trim()
      .toLowerCase();
    const invitations = await TeamInvitation.find({ teamName: normalizedTeam })
      .select("-tokenHash -__v")
      .sort({ createdAt: -1 })
      .lean();
    return invitations;
  }

  async revokeInvitation(teamName, invitationId) {
    const normalizedTeam = String(teamName || "")
      .trim()
      .toLowerCase();
    const invitation = await TeamInvitation.findOne({
      _id: invitationId,
      teamName: normalizedTeam,
    });
    if (!invitation) {
      const err = new Error("Invitation not found");
      err.statusCode = 404;
      throw err;
    }
    if (invitation.status !== "pending") {
      const err = new Error(
        `Cannot revoke invitation with status '${invitation.status}'`,
      );
      err.statusCode = 400;
      throw err;
    }
    invitation.status = "revoked";
    await invitation.save();
    return {
      _id: invitation._id,
      status: invitation.status,
    };
  }

  async getInvitationPreview(rawToken) {
    if (!rawToken) {
      const err = new Error("Invitation token is required");
      err.statusCode = 400;
      throw err;
    }
    const tokenHash = hashInviteToken(rawToken);
    const invitation = await TeamInvitation.findOne({ tokenHash }).lean();
    if (!invitation) {
      const err = new Error("Invitation not found");
      err.statusCode = 404;
      throw err;
    }
    if (
      invitation.status === "pending" &&
      invitation.expiresAt <= new Date()
    ) {
      await TeamInvitation.updateOne(
        { _id: invitation._id },
        { $set: { status: "expired" } },
      );
      invitation.status = "expired";
    }
    return {
      teamName: invitation.teamName,
      inviterName: invitation.inviterName,
      inviteeEmail: invitation.inviteeEmail,
      role: invitation.role,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
    };
  }

  async acceptInvitation({ rawToken, name, email }) {
    if (!rawToken || !name || !email) {
      const err = new Error(
        "Invitation token, name, and email are required",
      );
      err.statusCode = 400;
      throw err;
    }
    const tokenHash = hashInviteToken(rawToken);
    const invitation = await TeamInvitation.findOne({ tokenHash });
    if (!invitation) {
      const err = new Error("Invalid invitation token");
      err.statusCode = 404;
      throw err;
    }
    if (invitation.status !== "pending") {
      const err = new Error(`Invitation has already been ${invitation.status}`);
      err.statusCode = 400;
      throw err;
    }
    if (invitation.expiresAt <= new Date()) {
      invitation.status = "expired";
      await invitation.save();
      const err = new Error("Invitation has expired");
      err.statusCode = 400;
      throw err;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const displayName = String(name).trim();

    if (
      invitation.inviteeEmail &&
      invitation.inviteeEmail !== normalizedEmail
    ) {
      const err = new Error(
        "This invitation was issued for a different email address",
      );
      err.statusCode = 403;
      throw err;
    }

    const team = await Team.findById(invitation.teamId);
    if (!team || team.teamName !== invitation.teamName) {
      const err = new Error("Associated workspace not found");
      err.statusCode = 404;
      throw err;
    }

    // Enforce non-admin role from invitation
    const assignedRole =
      invitation.role === "moderator" ? "moderator" : "member";

    let member = team.members.find(
      (m) =>
        m.email?.toLowerCase() === normalizedEmail ||
        m.username?.toLowerCase() === displayName.toLowerCase(),
    );

    if (!member) {
      team.members.push({
        username: displayName,
        adminName: displayName,
        email: normalizedEmail,
        isAdmin: false,
        role: assignedRole,
        joinedAt: new Date(),
        lastLogin: new Date(),
        isActive: true,
      });
      await team.save();
      member = team.members[team.members.length - 1];
    } else {
      member.lastLogin = new Date();
      member.isActive = true;
      if (!member.email) member.email = normalizedEmail;
      if (!member.adminName) member.adminName = displayName;
      await team.save();
    }

    invitation.status = "accepted";
    invitation.acceptedBy = normalizedEmail;
    invitation.acceptedAt = new Date();
    await invitation.save();

    const memberRole = member.role || (member.isAdmin ? "admin" : assignedRole);
    const token = this.generateToken({
      teamName: team.teamName,
      username: member.username,
      adminName: member.adminName || member.username,
      email: member.email,
      isAdmin: !!member.isAdmin,
      role: memberRole,
      memberId: member._id,
    });

    return {
      success: true,
      token,
      user: {
        teamName: team.teamName,
        username: member.username,
        adminName: member.adminName || member.username,
        email: member.email,
        isAdmin: !!member.isAdmin,
        role: memberRole,
      },
    };
  }

  async getTeamMembers(teamName) {
    try {
      const team = await Team.findOne({ teamName: teamName.toLowerCase() });
      if (!team) {
        throw new Error("Team not found");
      }

      const members = team.members.map((member) => ({
        username: member.username,
        adminName: member.adminName || member.username,
        email: member.email || null,
        isAdmin: member.isAdmin,
        role: member.role || (member.isAdmin ? "admin" : "member"),
        lastLogin: member.lastLogin,
        joinedAt: member.joinedAt,
        isActive: !!member.isActive,
      }));

      return {
        success: true,
        teamName: team.teamName,
        adminName: team.adminName || null,
        members,
        totalMembers: members.length,
        activeCount: members.filter((member) => member.isActive).length,
      };
    } catch (error) {
      throw new Error(error.message || "Failed to get team members");
    }
  }

  async updateMemberActivity(teamName, username, isActive = true) {
    try {
      const team = await Team.findOne({ teamName: teamName.toLowerCase() });
      if (!team) {
        throw new Error("Team not found");
      }

      const normalizedUsername = username?.toLowerCase();
      const member = team.members.find(
        (m) => m.username?.toLowerCase() === normalizedUsername,
      );
      if (!member) {
        throw new Error("Member not found");
      }

      member.isActive = isActive;
      member.lastLogin = new Date();
      await team.save();

      return {
        success: true,
        message: "Member activity updated",
      };
    } catch (error) {
      throw new Error(error.message || "Failed to update member activity");
    }
  }

  async getValidatedTeamMember(teamName, username) {
    try {
      const team = await Team.findOne({ teamName: teamName.toLowerCase() });
      if (!team) {
        return null;
      }

      const member = team.members.find(
        (m) => m.username?.toLowerCase() === username?.toLowerCase(),
      );
      if (!member) {
        return null;
      }

      return {
        memberId: member._id,
        username: member.username,
        isAdmin: Boolean(member.isAdmin || member.role === "admin"),
        role: member.role || (member.isAdmin ? "admin" : "member"),
      };
    } catch (error) {
      return null;
    }
  }

  async validateTeamAccess(teamName, username) {
    const member = await this.getValidatedTeamMember(teamName, username);
    return !!member;
  }

  async getTeamMessages(teamName) {
    try {
      const messages = await Message.find({ teamName: teamName.toLowerCase() })
        .sort({ createdAt: 1, _id: 1 })
        .limit(100);
      return {
        success: true,
        teamName,
        messages,
      };
    } catch (error) {
      console.error("getTeamMessages error:", error);
      throw new Error(error.message || "Failed to get messages");
    }
  }
}

export default new AuthService();
