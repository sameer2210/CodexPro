import { jest } from '@jest/globals';
import { verifyToken, checkTeamAccess, requireAdmin } from '../../src/middlewares/authMiddleware.js';
import authService from '../../src/services/auth.service.js';
import sessionStore from '../../src/common/utils/sessionStore.js';

describe('Auth Middleware Unit & Security Tests', () => {
  let req;
  let res;
  let next;

  beforeEach(() => {
    req = {
      headers: {},
      params: {},
      user: null,
    };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    next = jest.fn();
    jest.clearAllMocks();
  });

  describe('verifyToken', () => {
    it('should return 401 when Authorization header is missing', async () => {
      await verifyToken(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          message: 'No token provided or invalid format',
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 401 when header format does not start with Bearer ', async () => {
      req.headers.authorization = 'Basic token123';

      await verifyToken(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 401 when token is invalid or expired', async () => {
      req.headers.authorization = 'Bearer invalid.token.value';
      jest.spyOn(authService, 'verifyToken').mockImplementation(() => {
        throw new Error('Invalid token');
      });

      await verifyToken(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          message: 'Invalid or expired token',
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 401 when team access validation fails', async () => {
      req.headers.authorization = 'Bearer valid.jwt.token';
      jest.spyOn(sessionStore, 'isTokenRevoked').mockResolvedValue(false);
      jest.spyOn(authService, 'verifyToken').mockReturnValue({
        teamName: 'team-alpha',
        username: 'alice',
        isAdmin: true,
      });
      jest.spyOn(authService, 'getValidatedTeamMember').mockResolvedValue(null);

      await verifyToken(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          message: 'Access denied - invalid team membership',
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    it('should attach user info to req and call next() on valid token and membership', async () => {
      req.headers.authorization = 'Bearer valid.jwt.token';
      jest.spyOn(sessionStore, 'isTokenRevoked').mockResolvedValue(false);
      const decodedPayload = {
        teamName: 'team-alpha',
        username: 'alice',
        isAdmin: true,
        memberId: '60d0fe4f5311236168a109ca',
      };
      jest.spyOn(authService, 'verifyToken').mockReturnValue(decodedPayload);
      jest.spyOn(authService, 'getValidatedTeamMember').mockResolvedValue({
        username: 'alice',
        isAdmin: true,
        role: 'admin',
        memberId: '60d0fe4f5311236168a109ca',
      });

      await verifyToken(req, res, next);

      expect(req.user).toEqual({
        teamName: 'team-alpha',
        username: 'alice',
        isAdmin: true,
        role: 'admin',
        memberId: '60d0fe4f5311236168a109ca',
      });
      expect(next).toHaveBeenCalledTimes(1);
    });
  });

  describe('checkTeamAccess', () => {
    it('should call next() when user belongs to the requested team', () => {
      req.user = { teamName: 'DreamTeam', username: 'alice' };
      req.params = { teamName: 'dreamteam' };

      checkTeamAccess(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(res.status).not.toHaveBeenCalled();
    });

    it('should return 403 when user belongs to a different team', () => {
      req.user = { teamName: 'TeamA', username: 'alice' };
      req.params = { teamName: 'TeamB' };

      checkTeamAccess(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          message: 'Access denied - not a member of this team',
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 403 when req.user is missing', () => {
      req.user = null;
      req.params = { teamName: 'TeamA' };

      checkTeamAccess(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('requireAdmin', () => {
    it('should call next() when user is admin', () => {
      req.user = { username: 'adminUser', isAdmin: true };

      requireAdmin(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
    });

    it('should return 403 when user is not admin', () => {
      req.user = { username: 'regularUser', isAdmin: false };

      requireAdmin(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          message: 'Admin access required',
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 403 when req.user is undefined', () => {
      req.user = null;

      requireAdmin(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
    });
  });
});
