import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import axiosClient from "../api/config";
import {
  clearAcademySession,
  getAcademyToken,
  getValidAcademyToken,
  setActiveAuthContext,
} from "../api/authTokens";
import { disconnectSharedSocket } from "../services/socket/socketClient";
import logger from "../utils/logger";

const AuthContext = createContext();

const readAcademyUser = () => {
  try {
    return JSON.parse(localStorage.getItem("academy_user") || "null");
  } catch {
    return null;
  }
};

const persistAcademySession = (user, token) => {
  localStorage.setItem("academy_token", token);
  localStorage.setItem("academy_user", JSON.stringify(user));
  setActiveAuthContext("academy");
};

/**
 * Academy / individual-user authentication only.
 * Team collaboration auth remains in Redux authSlice + codex_token.
 */
export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => getValidAcademyToken());
  const [user, setUser] = useState(() =>
    getValidAcademyToken() ? readAcademyUser() : null,
  );
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const rawToken = getAcademyToken();
    const validToken = getValidAcademyToken();

    if (validToken) {
      setToken(validToken);
      setUser(readAcademyUser());
      logger.debug("Auth", "Session hydrated", { hasToken: true });
      return () => {
        active = false;
      };
    }

    if (rawToken && !validToken) {
      axiosClient
        .post("/user/refresh")
        .then((res) => {
          if (!active) return;
          const newToken = res?.data?.token;
          if (newToken) {
            const nextUser = res.data.user || readAcademyUser();
            persistAcademySession(nextUser, newToken);
            setToken(newToken);
            setUser(nextUser);
            logger.debug("Auth", "Session refreshed on hydration", {
              hasToken: true,
            });
          } else {
            clearAcademySession();
            setToken(null);
            setUser(null);
          }
        })
        .catch(() => {
          if (!active) return;
          clearAcademySession();
          setToken(null);
          setUser(null);
          logger.debug("Auth", "Expired session cleared on hydration", {
            hasToken: false,
          });
        });
    } else {
      logger.debug("Auth", "Session hydrated", { hasToken: false });
    }

    return () => {
      active = false;
    };
  }, []);

  const isAuthenticated = !!token;

  const login = useCallback(async (emailId, password) => {
    setIsLoading(true);
    try {
      const normalizedEmail = String(emailId || "")
        .trim()
        .toLowerCase();
      const response = await axiosClient.post("/user/login", {
        emailId: normalizedEmail,
        password,
      });
      const data = response?.data;
      if (data?.token && data?.user) {
        persistAcademySession(data.user, data.token);
        setToken(data.token);
        setUser(data.user);
        logger.info("Auth", "Individual login succeeded", {
          userId: data.user._id || data.user.id,
        });
        return { success: true, identity: "user", user: data.user };
      }
      logger.warn("Auth", "Individual login failed", { reason: "missing_session" });
      return {
        success: false,
        message: data?.message || "Login failed",
      };
    } catch (error) {
      const data = error.response?.data;
      logger.warn("Auth", "Individual login failed", {
        status: error.response?.status,
        needsVerification: !!data?.needsVerification,
      });
      return {
        success: false,
        message: data?.message || error.message || "Login failed",
        needsVerification: !!data?.needsVerification,
        email: data?.email,
      };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const register = useCallback(
    async ({ firstName, emailId, password, confirmPassword }) => {
      setIsLoading(true);
      try {
        const normalizedEmail = String(emailId || "").trim().toLowerCase();
        const response = await axiosClient.post("/user/register", {
          firstName: String(firstName || "").trim(),
          emailId: normalizedEmail,
          password,
          confirmPassword,
        });
        const data = response?.data;
        if (data?.token && data?.user) {
          persistAcademySession(data.user, data.token);
          setToken(data.token);
          setUser(data.user);
          logger.info("Auth", "Individual registration succeeded", {
            userId: data.user._id || data.user.id,
          });
          return {
            success: true,
            user: data.user,
            needsVerification: !!data?.needsVerification,
          };
        }
        if (data?.success && data?.needsVerification) {
          logger.info("Auth", "Individual registration pending verification");
          return {
            success: true,
            needsVerification: true,
            email: data.email || normalizedEmail,
            emailDelivered: !!data.emailDelivered,
            message: data.message,
            user: data.user,
          };
        }
        return {
          success: false,
          message: data?.message || "Registration failed",
        };
      } catch (error) {
        const data = error.response?.data;
        return {
          success: false,
          message:
            data?.message || error.message || "Registration failed",
          needsVerification: !!data?.needsVerification,
          email: data?.email,
        };
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  const verifyEmailOtp = useCallback(async (email, otp) => {
    setIsLoading(true);
    try {
      const response = await axiosClient.post("/user/verifyEmailOTP", {
        email: String(email || "").trim().toLowerCase(),
        otp: String(otp || "").trim(),
      });
      const data = response?.data;
      if (data?.token && data?.user) {
        persistAcademySession(data.user, data.token);
        setToken(data.token);
        setUser(data.user);
        return { success: true, user: data.user, message: data.message };
      }
      if (data?.success) {
        return { success: true, user: data.user, message: data.message };
      }
      return {
        success: false,
        message: data?.message || "Verification failed",
      };
    } catch (error) {
      return {
        success: false,
        message:
          error.response?.data?.message ||
          error.message ||
          "Verification failed",
      };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const resendVerificationOtp = useCallback(async (email) => {
    setIsLoading(true);
    try {
      const response = await axiosClient.post(
        "/user/requestEmailVerificationOTP",
        {
          email: String(email || "").trim().toLowerCase(),
        },
      );
      const data = response?.data;
      return {
        success: !!data?.success,
        emailDelivered: !!data?.emailDelivered,
        message: data?.message || "Verification code requested",
      };
    } catch (error) {
      return {
        success: false,
        message:
          error.response?.data?.message ||
          error.message ||
          "Failed to resend verification code",
      };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const requestEmailLoginOtp = useCallback(async (email) => {
    setIsLoading(true);
    try {
      const response = await axiosClient.post("/user/requestEmailLoginOTP", {
        email: String(email || "").trim().toLowerCase(),
      });
      const data = response?.data;
      return {
        success: !!data?.success,
        emailDelivered: !!data?.emailDelivered,
        cooldownSeconds: data?.cooldownSeconds || 60,
        message: data?.message || "Verification code sent to email",
      };
    } catch (error) {
      return {
        success: false,
        retryAfterSeconds: error.response?.data?.retryAfterSeconds,
        message:
          error.response?.data?.message ||
          error.message ||
          "Failed to send verification code",
      };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const verifyEmailLoginOtp = useCallback(async (email, otp, firstName) => {
    setIsLoading(true);
    try {
      const response = await axiosClient.post("/user/verifyEmailLoginOTP", {
        email: String(email || "").trim().toLowerCase(),
        otp: String(otp || "").trim(),
        ...(firstName ? { firstName: String(firstName).trim() } : {}),
      });
      const data = response?.data;
      if (data?.token && data?.user) {
        persistAcademySession(data.user, data.token);
        setToken(data.token);
        setUser(data.user);
        return { success: true, user: data.user, message: data.message };
      }
      return {
        success: false,
        message: data?.message || "Verification failed",
      };
    } catch (error) {
      return {
        success: false,
        message:
          error.response?.data?.message ||
          error.message ||
          "Verification failed",
      };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const formatPhoneForApitxt = (phoneNumber, countryCode = "+91") => {
    const raw = String(phoneNumber || "").trim();
    if (!raw) return "";
    if (raw.startsWith("+")) return raw;
    const cc = String(countryCode || "+91").trim();
    return cc ? `${cc}${raw}` : raw;
  };

  const requestMobileOtp = useCallback(async (phoneNumber, countryCode = "+91") => {
    setIsLoading(true);
    try {
      const phone = formatPhoneForApitxt(phoneNumber, countryCode);
      const response = await axiosClient.post("/otp/send", { phone });
      const data = response?.data;
      return {
        success: !!data?.success,
        smsDelivered: !!data?.success,
        phoneNumber: phone,
        cooldownSeconds: data?.cooldownSeconds || 30,
        message: data?.message || "OTP sent successfully",
      };
    } catch (error) {
      return {
        success: false,
        retryAfterSeconds:
          error.response?.data?.details?.retryAfterSeconds ||
          error.response?.data?.retryAfterSeconds,
        message:
          error.response?.data?.message ||
          error.message ||
          "Failed to send SMS OTP",
      };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const resendMobileOtp = useCallback(async (phoneNumber, countryCode = "+91") => {
    setIsLoading(true);
    try {
      const phone = formatPhoneForApitxt(phoneNumber, countryCode);
      const response = await axiosClient.post("/otp/resend", { phone });
      const data = response?.data;
      return {
        success: !!data?.success,
        smsDelivered: !!data?.success,
        phoneNumber: phone,
        cooldownSeconds: data?.cooldownSeconds || 30,
        message: data?.message || "OTP resent successfully",
      };
    } catch (error) {
      return {
        success: false,
        retryAfterSeconds:
          error.response?.data?.details?.retryAfterSeconds ||
          error.response?.data?.retryAfterSeconds,
        message:
          error.response?.data?.message ||
          error.message ||
          "Failed to resend SMS OTP",
      };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const verifyMobileOtp = useCallback(
    async (phoneNumber, countryCode, otp, firstName) => {
      setIsLoading(true);
      try {
        const response = await axiosClient.post("/user/verifyMobileOTP", {
          phoneNumber: String(phoneNumber || "").trim(),
          countryCode: String(countryCode || "").trim(),
          otp: String(otp || "").trim(),
          ...(firstName ? { firstName: String(firstName).trim() } : {}),
        });
        const data = response?.data;
        if (data?.token && data?.user) {
          persistAcademySession(data.user, data.token);
          setToken(data.token);
          setUser(data.user);
          logger.info("Auth", "Mobile OTP verified", {
            userId: data.user._id || data.user.id,
          });
          return { success: true, user: data.user, message: data.message };
        }
        return {
          success: false,
          message: data?.message || "Mobile verification failed",
        };
      } catch (error) {
        return {
          success: false,
          message:
            error.response?.data?.message ||
            error.message ||
            "Mobile verification failed",
        };
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  const loginWithGoogle = useCallback(async (credential) => {
    setIsLoading(true);
    try {
      const response = await axiosClient.post("/user/googleLogin", {
        credential,
      });
      const data = response?.data;
      if (data?.token && data?.user) {
        persistAcademySession(data.user, data.token);
        setToken(data.token);
        setUser(data.user);
        logger.info("Auth", "Google sign-in succeeded", {
          userId: data.user._id || data.user.id,
        });
        return { success: true, user: data.user };
      }
      return {
        success: false,
        message: data?.message || "Google sign-in failed",
      };
    } catch (error) {
      return {
        success: false,
        message:
          error.response?.data?.message ||
          error.message ||
          "Google sign-in failed",
      };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    logger.info("Auth", "Individual logout requested");
    try {
      await axiosClient.post("/user/logout").catch(() => {});
    } catch {
      /* ignore */
    }
    clearAcademySession();
    disconnectSharedSocket();
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user: user ? { ...user, token } : null,
      token,
      isAuthenticated,
      isLoading,
      login,
      register,
      verifyEmailOtp,
      resendVerificationOtp,
      requestEmailLoginOtp,
      verifyEmailLoginOtp,
      requestMobileOtp,
      resendMobileOtp,
      verifyMobileOtp,
      loginWithGoogle,
      logout,
      identity: "academy",
    }),
    [
      user,
      token,
      isAuthenticated,
      isLoading,
      login,
      register,
      verifyEmailOtp,
      resendVerificationOtp,
      requestEmailLoginOtp,
      verifyEmailLoginOtp,
      requestMobileOtp,
      resendMobileOtp,
      verifyMobileOtp,
      loginWithGoogle,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    return {
      user: readAcademyUser(),
      token: getAcademyToken(),
      isAuthenticated: !!getAcademyToken(),
      isLoading: false,
      login: async () => ({ success: false }),
      register: async () => ({ success: false }),
      verifyEmailOtp: async () => ({ success: false }),
      resendVerificationOtp: async () => ({ success: false }),
      requestEmailLoginOtp: async () => ({ success: false }),
      verifyEmailLoginOtp: async () => ({ success: false }),
      requestMobileOtp: async () => ({ success: false }),
      resendMobileOtp: async () => ({ success: false }),
      verifyMobileOtp: async () => ({ success: false }),
      loginWithGoogle: async () => ({ success: false }),
      logout: async () => {},
      identity: "academy",
    };
  }
  return context;
};
