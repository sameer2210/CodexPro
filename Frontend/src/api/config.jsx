import axios from "axios";
import { notify } from "../lib/notify";
import logger from "../utils/logger";
import {
  clearAcademySession,
  clearTeamSession,
  emitAuthSessionChange,
  getAuthToken,
  getAuthTokenForUrl,
  getAcademyToken,
  getTeamToken,
  isAcademyApiPath,
  isProjectApiPath,
  isTeamApiPath,
} from "./authTokens";

export {
  clearAcademySession,
  clearTeamSession,
  getAuthToken,
  getAuthTokenForUrl,
  getAcademyToken,
  getTeamToken,
  isAcademyApiPath,
  isProjectApiPath,
  isTeamApiPath,
};

/** Canonical API base URL (includes `/api`). */
export const getApiBaseURL = () =>
  import.meta.env.VITE_API_URL ||
  `${import.meta.env.VITE_BACKEND_URL || "http://localhost:8000"}/api`;

const api = axios.create({
  baseURL: getApiBaseURL(),
  withCredentials: true,
  timeout: 15000,
  timeoutErrorMessage: "Request timed out. Please try again.",
});

api.interceptors.request.use(
  (config) => {
    const token = getAuthTokenForUrl(config.url || "");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    logger.debug("API", "Request", {
      method: (config.method || "GET").toUpperCase(),
      path: String(config.url || "").split("?")[0],
    });
    return config;
  },
  (error) => {
    logger.error("API", "Request setup failed", { message: error?.message });
    return Promise.reject(error);
  },
);

const AUTH_FORM_PATHS = [
  "/auth/login",
  "/auth/register",
  "/auth/google",
  "/user/login",
  "/user/register",
  "/user/googleLogin",
  "/user/verifyEmailOTP",
  "/user/requestEmailVerificationOTP",
  "/user/requestEmailLoginOTP",
  "/user/verifyEmailLoginOTP",
  "/otp/send",
  "/otp/resend",
  "/otp/verify",
  "/user/verifyMobileOTP",
  "/user/refresh",
  "/user/link/mobile/request",
  "/user/link/mobile/verify",
  "/user/link/email/request",
  "/user/link/email/verify",
];

let teamRedirectInProgress = false;
let academyRedirectInProgress = false;
let academyRefreshPromise = null;

const refreshAcademyAccessToken = async () => {
  if (!academyRefreshPromise) {
    academyRefreshPromise = api
      .post("/user/refresh")
      .then((res) => {
        const newToken = res?.data?.token;
        if (newToken) {
          localStorage.setItem("academy_token", newToken);
          if (res.data.user) {
            localStorage.setItem("academy_user", JSON.stringify(res.data.user));
          }
          emitAuthSessionChange({ type: "refreshed", context: "academy" });
          return newToken;
        }
        return null;
      })
      .finally(() => {
        academyRefreshPromise = null;
      });
  }
  return academyRefreshPromise;
};

api.interceptors.response.use(
  (response) => {
    logger.debug("API", "Response", {
      method: (response?.config?.method || "GET").toUpperCase(),
      path: String(response?.config?.url || "").split("?")[0],
      status: response?.status,
    });
    return response;
  },
  async (error) => {
    const status = error.response?.status;
    const originalRequest = error.config || {};
    const requestUrl = originalRequest.url || "";
    const isAuthFormRequest = AUTH_FORM_PATHS.some((p) =>
      requestUrl.includes(p),
    );
    const pathname = window.location.pathname;
    const isAuthPage =
      pathname === "/login" ||
      pathname === "/register" ||
      pathname.startsWith("/invite") ||
      pathname.startsWith("/academy/");

    if (status === 401 && !isAuthFormRequest && !isAuthPage) {
      const canRefreshAcademy =
        (isAcademyApiPath(requestUrl) || isProjectApiPath(requestUrl)) &&
        !!getAcademyToken() &&
        !originalRequest._retry;

      if (canRefreshAcademy) {
        originalRequest._retry = true;
        try {
          const newToken = await refreshAcademyAccessToken();
          if (newToken) {
            originalRequest.headers = {
              ...(originalRequest.headers || {}),
              Authorization: `Bearer ${newToken}`,
            };
            return api(originalRequest);
          }
        } catch {
          // fall through to clearAcademySession below
        }
      }

      if (isTeamApiPath(requestUrl)) {
        const hadTeamToken = !!getTeamToken();
        clearTeamSession();
        // Only redirect to /login if a Team token actually existed (expired/revoked)
        // and no Individual session is keeping the user on a shared shell.
        if (hadTeamToken && !getAcademyToken() && !teamRedirectInProgress) {
          teamRedirectInProgress = true;
          window.location.assign("/login");
        }
      } else if (isAcademyApiPath(requestUrl) || isProjectApiPath(requestUrl)) {
        const hadAcademyToken = !!getAcademyToken();
        if (hadAcademyToken) {
          clearAcademySession();
          if (!getTeamToken() && !academyRedirectInProgress) {
            academyRedirectInProgress = true;
            window.location.assign("/login");
          }
        } else if (getTeamToken() && !teamRedirectInProgress) {
          // Single-login compatibility: Team token used for Academy/Project was rejected
          clearTeamSession();
          teamRedirectInProgress = true;
          window.location.assign("/login");
        }
      }
    }

    if (!isAuthFormRequest) {
      logger.warn("API", "Request failed", {
        method: originalRequest?.method?.toUpperCase(),
        path: requestUrl.split("?")[0],
        status: status || "NETWORK_ERROR",
      });
      notify(error.response?.data?.message || "Network error", "error");
    }
    return Promise.reject(error);
  },
);

export const apiFetch = (path, options = {}) => {
  const token = getAuthTokenForUrl(path);
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const url = path.startsWith("http")
    ? path
    : `${getApiBaseURL()}${path.startsWith("/") ? path : `/${path}`}`;
  return fetch(url, {
    credentials: "include",
    ...options,
    headers,
  });
};

export const axiosClient = api;
export default api;
